import React, { useEffect, useState } from 'react';
import {
  Landmark,
  CheckCircle2,
  Lock,
  ArrowDownLeft,
  ArrowUpRight,
  Printer,
  FileSpreadsheet,
  RefreshCw,
} from 'lucide-react';
import { api } from '../../services/apiClient';
import { useStore } from '../../store/useStore';
import { useToast } from '../../components/common/Toast';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';

export const RegisterSessionPage: React.FC = () => {
  const { showToast } = useToast();
  const { branches, setActiveRegisterSession } = useStore();

  const [current, setCurrent] = useState<any | null>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [zReport, setZReport] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  // Open form
  const [registerName, setRegisterName] = useState('Main Counter POS');
  const [openingBalance, setOpeningBalance] = useState('1000');
  const [branchId, setBranchId] = useState('');

  // Close modal
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [closingBalance, setClosingBalance] = useState('');
  const [closeNotes, setCloseNotes] = useState('');

  // Cash movement modal
  const [showMoveModal, setShowMoveModal] = useState(false);
  const [moveType, setMoveType] = useState<'CashIn' | 'CashOut' | 'Drop'>('CashIn');
  const [moveAmount, setMoveAmount] = useState('');
  const [moveReason, setMoveReason] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [cur, hist] = await Promise.all([
        api.cashRegisters.current().catch(() => null),
        api.cashRegisters.history().catch(() => []),
      ]);
      setCurrent(cur);
      setActiveRegisterSession(cur || null);
      setHistory(hist || []);
      if (cur?.id) {
        const zr = await api.cashRegisters.zReport(cur.id).catch(() => null);
        setZReport(zr);
      } else if (hist?.length > 0) {
        const zr = await api.cashRegisters.zReport(hist[0].id).catch(() => null);
        setZReport(zr);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleOpenRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const opened = await api.cashRegisters.open({
        registerName: registerName || 'Main Counter POS',
        openingBalance: Number(openingBalance) || 0,
        branchId: branchId && /^\d+$/.test(branchId) ? Number(branchId) : undefined,
      });
      setCurrent(opened);
      setActiveRegisterSession(opened);
      showToast('Cash register shift opened', 'success');
      await loadData();
    } catch (err: any) {
      showToast(err.message || 'Could not open register', 'error');
    }
  };

  const handleCloseRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!current) return;
    try {
      const closed = await api.cashRegisters.close({
        registerId: current.id,
        closingBalance: Number(closingBalance) || 0,
        notes: closeNotes,
      });
      setShowCloseModal(false);
      setClosingBalance('');
      setCloseNotes('');
      setActiveRegisterSession(null);
      showToast(`Register closed. Variance: ₹${(closed.variance ?? 0).toFixed(2)}`, 'info');
      await loadData();
      const zr = await api.cashRegisters.zReport(closed.id).catch(() => null);
      if (zr) setZReport(zr);
    } catch (err: any) {
      showToast(err.message || 'Could not close register', 'error');
    }
  };

  const handleCashMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!current) return;
    try {
      await api.cashRegisters.recordMovement({
        registerId: current.id,
        movementType: moveType,
        amount: Number(moveAmount) || 0,
        reason: moveReason || moveType,
      });
      setShowMoveModal(false);
      setMoveAmount('');
      setMoveReason('');
      showToast(`${moveType} recorded`, 'success');
      await loadData();
    } catch (err: any) {
      showToast(err.message || 'Failed to record cash movement', 'error');
    }
  };

  const loadZReport = async (id: number) => {
    try {
      const zr = await api.cashRegisters.zReport(id);
      setZReport(zr);
    } catch (err: any) {
      showToast(err.message || 'Could not load Z-Report', 'error');
    }
  };

  return (
    <div className="space-y-6 w-full">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <Landmark className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Cash Register & Z-Report</h1>
            <p className="text-xs text-slate-500">Manage shift opening cash, cash-in/out drops, and end-of-day Z-Report reconciliation</p>
          </div>
        </div>
        <button
          onClick={() => void loadData()}
          className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Active Session or Open Form */}
      {!current ? (
        <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs max-w-xl">
          <h2 className="text-sm font-bold text-slate-900 mb-1">Open Cash Register Shift</h2>
          <p className="text-xs text-slate-500 mb-4">Count your starting drawer float and open a register session before billing.</p>
          <form onSubmit={handleOpenRegister} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Register / Counter Name</label>
              <input
                type="text"
                required
                value={registerName}
                onChange={(e) => setRegisterName(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Opening Cash Float (₹)</label>
                <input
                  type="number"
                  required
                  min="0"
                  value={openingBalance}
                  onChange={(e) => setOpeningBalance(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Branch (Optional)</label>
                <select
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                >
                  <option value="">Main / Default</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-sm"
            >
              Open Register Shift
            </button>
          </form>
        </div>
      ) : (
        <div className="bg-white p-6 rounded-2xl border border-emerald-200 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Badge variant="success" size="md">
                <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> OPEN SHIFT
              </Badge>
              <div>
                <h2 className="text-base font-bold text-slate-900">{current.registerName}</h2>
                <p className="text-xs text-slate-500">
                  Opened by {current.openedByName || 'Cashier'} at {new Date(current.openedAt).toLocaleString()}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => {
                  setMoveType('CashIn');
                  setShowMoveModal(true);
                }}
                className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-bold flex items-center gap-1"
              >
                <ArrowDownLeft className="w-3.5 h-3.5" /> Cash In
              </button>
              <button
                onClick={() => {
                  setMoveType('CashOut');
                  setShowMoveModal(true);
                }}
                className="px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 rounded-xl text-xs font-bold flex items-center gap-1"
              >
                <ArrowUpRight className="w-3.5 h-3.5" /> Cash Out / Drop
              </button>
              <button
                onClick={() => {
                  setClosingBalance(String(current.expectedCash ?? current.openingBalance));
                  setShowCloseModal(true);
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
              >
                <Lock className="w-3.5 h-3.5" /> Close Register
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              { label: 'Opening Float', val: current.openingBalance },
              { label: 'Cash Sales', val: current.totalCash },
              { label: 'UPI + Card', val: (current.totalUPI || 0) + (current.totalCard || 0) },
              { label: 'Cash In / Out', val: (current.totalCashIn || 0) - (current.totalCashOut || 0) },
              { label: 'Expected Drawer Cash', val: current.expectedCash, highlight: true },
            ].map((card) => (
              <div
                key={card.label}
                className={`p-3.5 rounded-xl border ${card.highlight ? 'bg-emerald-50 border-emerald-200' : 'bg-slate-50 border-slate-200'}`}
              >
                <p className="text-[11px] font-semibold text-slate-500">{card.label}</p>
                <p className={`text-lg font-black font-mono mt-0.5 ${card.highlight ? 'text-emerald-800' : 'text-slate-900'}`}>
                  ₹{(card.val ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Z-Report + Session History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Z-Report Card */}
        <div className="lg:col-span-6 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-indigo-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Z-Report {zReport?.session ? `— ${zReport.session.registerName}` : ''}
              </h3>
            </div>
            {zReport && (
              <button
                onClick={() => window.print()}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold flex items-center gap-1"
              >
                <Printer className="w-3.5 h-3.5" /> Print Z-Report
              </button>
            )}
          </div>

          {!zReport ? (
            <p className="text-xs text-slate-400 py-8 text-center">Select a session from history or open a register to view its Z-Report.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {[
                { label: 'Bills Processed', val: `${zReport.invoiceCount} bills (${zReport.returnCount} returns)`, raw: true },
                { label: 'Gross Sales', val: zReport.grossSales },
                { label: 'Total Discounts', val: -zReport.totalDiscounts },
                { label: 'Total Tax (GST)', val: zReport.totalTax },
                { label: 'Net Sales', val: zReport.netSales, bold: true },
                { label: 'Cash Sales', val: zReport.cashSales },
                { label: 'Card Sales', val: zReport.cardSales },
                { label: 'UPI Sales', val: zReport.upiSales },
                { label: 'Credit (Khata) Sales', val: zReport.creditSales },
                { label: 'Total Returns / Refunds', val: -zReport.totalReturns },
                { label: 'Cash In / Paid-In', val: zReport.totalCashIn },
                { label: 'Cash Out / Safe Drops', val: -zReport.totalCashOut },
                { label: 'Expected Cash in Drawer', val: zReport.expectedCashInDrawer, bold: true },
                { label: 'Actual Counted Cash', val: zReport.actualCashCounted },
                { label: 'Over / Short Variance', val: zReport.overShortVariance, bold: true, highlight: true },
              ].map((row: any) => (
                <div
                  key={row.label}
                  className={`flex justify-between py-1.5 ${row.bold ? 'border-t border-slate-200 font-bold text-slate-900 pt-2' : 'text-slate-600'}`}
                >
                  <span>{row.label}</span>
                  <span
                    className={`font-mono ${
                      row.highlight
                        ? row.val < 0
                          ? 'text-rose-600'
                          : 'text-emerald-600'
                        : ''
                    }`}
                  >
                    {row.raw ? row.val : `₹${Number(row.val || 0).toFixed(2)}`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* History Table */}
        <div className="lg:col-span-6 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs space-y-4">
          <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">Shift History</h3>
          {history.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">No register sessions recorded yet.</p>
          ) : (
            <div className="space-y-2 max-h-[460px] overflow-y-auto">
              {history.map((s) => (
                <button
                  key={s.id}
                  onClick={() => void loadZReport(s.id)}
                  className="w-full p-3 bg-slate-50 hover:bg-indigo-50/50 border border-slate-200 rounded-xl flex items-center justify-between text-left transition-colors"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900">{s.registerName}</span>
                      <Badge variant={s.status === 'Open' ? 'success' : 'neutral'} size="sm">
                        {s.status}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {new Date(s.openedAt).toLocaleString()} • {s.openedByName || 'Cashier'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-black font-mono text-slate-900">₹{(s.totalSales ?? 0).toLocaleString()}</p>
                    {s.status === 'Closed' && (
                      <p className={`text-[10px] font-mono font-bold ${s.variance < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                        Var: ₹{(s.variance ?? 0).toFixed(2)}
                      </p>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Close Register Modal */}
      <Modal
        isOpen={showCloseModal}
        onClose={() => setShowCloseModal(false)}
        title="Close Cash Register & Generate Z-Report"
        maxWidth="md"
      >
        <form onSubmit={handleCloseRegister} className="space-y-3">
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex justify-between text-xs">
            <span className="text-slate-600">Expected Cash in Drawer</span>
            <span className="font-mono font-bold text-slate-900">₹{(current?.expectedCash ?? 0).toFixed(2)}</span>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Actual Cash Counted (₹)</label>
            <input
              type="number"
              step="0.01"
              required
              value={closingBalance}
              onChange={(e) => setClosingBalance(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-base font-mono font-bold"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Closing Notes</label>
            <textarea
              rows={2}
              value={closeNotes}
              onChange={(e) => setCloseNotes(e.target.value)}
              placeholder="Note any cash variance or handover notes..."
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
            />
          </div>
          <button type="submit" className="w-full py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold">
            Confirm Close & Finalize Z-Report
          </button>
        </form>
      </Modal>

      {/* Cash Movement Modal */}
      <Modal
        isOpen={showMoveModal}
        onClose={() => setShowMoveModal(false)}
        title={`Record ${moveType}`}
        maxWidth="md"
      >
        <form onSubmit={handleCashMovement} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Movement Type</label>
            <select
              value={moveType}
              onChange={(e) => setMoveType(e.target.value as any)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold"
            >
              <option value="CashIn">Cash In (Float Addition)</option>
              <option value="CashOut">Cash Out (Petty Payout)</option>
              <option value="Drop">Safe Drop</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Amount (₹)</label>
            <input
              type="number"
              required
              min="1"
              step="0.01"
              value={moveAmount}
              onChange={(e) => setMoveAmount(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-base font-mono font-bold"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Reason</label>
            <input
              type="text"
              required
              value={moveReason}
              onChange={(e) => setMoveReason(e.target.value)}
              placeholder="e.g. Change coins added / Safe drop"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
            />
          </div>
          <button type="submit" className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold">
            Save Cash Movement
          </button>
        </form>
      </Modal>
    </div>
  );
};

export default RegisterSessionPage;
