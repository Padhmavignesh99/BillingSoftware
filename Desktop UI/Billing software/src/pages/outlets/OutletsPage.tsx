import React, { useEffect, useState } from 'react';
import { Store, Plus, TrendingUp, AlertTriangle, Monitor, RefreshCw, CheckCircle2 } from 'lucide-react';
import { api } from '../../services/apiClient';
import { useStore } from '../../store/useStore';
import { useToast } from '../../components/common/Toast';
import { Modal } from '../../components/ui/Modal';
import { Badge } from '../../components/ui/Badge';

export const OutletsPage: React.FC = () => {
  const { showToast } = useToast();
  const { activeBranchId, setActiveBranchId, syncWithBackend } = useStore();

  const [analytics, setAnalytics] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const data = await api.outlets.analytics();
      setAnalytics(data);
    } catch {
      setAnalytics(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.business.createBranch({ name, code, city, state: stateName, phone, address });
      setShowModal(false);
      setName('');
      setCode('');
      setCity('');
      setStateName('');
      setPhone('');
      setAddress('');
      showToast(`Outlet "${name}" created`, 'success');
      await syncWithBackend().catch(() => {});
      await load();
    } catch (err: any) {
      showToast(err.message || 'Could not create branch', 'error');
    }
  };

  return (
    <div className="space-y-6 w-full">
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
            <Store className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Multi-Outlet & Branch Control</h1>
            <p className="text-xs text-slate-500">Centralized sales, active register monitoring, stock alerts, and top sellers across all outlets</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => void load()}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            onClick={() => setShowModal(true)}
            className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Add Outlet / Branch
          </button>
        </div>
      </div>

      {/* Network Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: "Today's Network Sales", val: `₹${(analytics?.totalNetworkSalesToday ?? 0).toLocaleString()}` },
          { label: 'This Month Sales', val: `₹${(analytics?.totalNetworkSalesMonth ?? 0).toLocaleString()}` },
          { label: "Today's Orders", val: String(analytics?.totalOrdersToday ?? 0) },
          { label: 'Active Outlets', val: String(analytics?.activeBranches ?? 0) },
          { label: 'Open POS Registers', val: String(analytics?.openRegistersCount ?? 0) },
        ].map((k) => (
          <div key={k.label} className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
            <p className="text-[11px] font-semibold text-slate-500">{k.label}</p>
            <p className="text-xl font-black text-slate-900 mt-1 font-mono">{k.val}</p>
          </div>
        ))}
      </div>

      {/* Branch Cards */}
      {loading ? (
        <div className="p-10 text-center text-xs text-slate-400">Loading outlet analytics...</div>
      ) : !analytics || (analytics.branches || []).length === 0 ? (
        <div className="bg-white p-10 rounded-2xl border border-slate-200 text-center text-xs text-slate-400">
          No branches found. Add your first branch outlet above.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {analytics.branches.map((b: any) => {
            const isSelected = activeBranchId === String(b.branchId);
            return (
              <div
                key={b.branchId}
                className={`bg-white p-5 rounded-2xl border shadow-2xs space-y-4 ${
                  isSelected ? 'border-emerald-400 ring-2 ring-emerald-500/20' : 'border-slate-200/80'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900">{b.branchName}</h3>
                      {b.branchCode && <span className="text-[10px] font-mono bg-slate-100 px-1.5 py-0.5 rounded">{b.branchCode}</span>}
                      {b.isMainBranch && <Badge variant="indigo" size="sm">Main</Badge>}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{b.city || 'Primary Location'}</p>
                  </div>
                  <button
                    onClick={() => {
                      setActiveBranchId(isSelected ? null : String(b.branchId));
                      showToast(isSelected ? 'Cleared branch filter' : `Active POS branch: ${b.branchName}`, 'info');
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 ${
                      isSelected
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{isSelected ? 'Active Scope' : 'Switch Scope'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                    <p className="text-[10px] font-semibold text-slate-500">Today Sales</p>
                    <p className="text-sm font-black font-mono text-slate-900">₹{(b.todaySales ?? 0).toLocaleString()}</p>
                    <p className="text-[10px] text-slate-400">{b.todayOrders} orders</p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                    <p className="text-[10px] font-semibold text-slate-500">Register Status</p>
                    <p className="text-xs font-bold mt-0.5 flex items-center gap-1">
                      <Monitor className={`w-3.5 h-3.5 ${b.hasOpenRegister ? 'text-emerald-600' : 'text-slate-400'}`} />
                      <span>{b.hasOpenRegister ? 'Open' : 'Closed'}</span>
                    </p>
                    <p className="text-[10px] text-slate-400 truncate">{b.activeCashier || 'No active shift'}</p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                    <p className="text-[10px] font-semibold text-slate-500">Low Stock Alerts</p>
                    <p className={`text-sm font-black font-mono flex items-center gap-1 ${b.lowStockCount > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                      {b.lowStockCount > 0 && <AlertTriangle className="w-3.5 h-3.5" />}
                      <span>{b.lowStockCount}</span>
                    </p>
                    <p className="text-[10px] text-slate-400">items</p>
                  </div>
                </div>

                {(b.topProducts || []).length > 0 && (
                  <div className="pt-2 border-t border-slate-100">
                    <p className="text-[11px] font-bold text-slate-500 uppercase mb-2 flex items-center gap-1">
                      <TrendingUp className="w-3.5 h-3.5 text-emerald-600" /> Top Selling Products (This Month)
                    </p>
                    <div className="space-y-1">
                      {b.topProducts.map((tp: any) => (
                        <div key={tp.productId} className="flex justify-between text-xs text-slate-700">
                          <span className="truncate">{tp.productName} ({tp.quantitySold} sold)</span>
                          <span className="font-mono font-bold">₹{(tp.revenue ?? 0).toLocaleString()}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title="Add New Outlet / Branch" maxWidth="md">
        <form onSubmit={handleCreateBranch} className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Branch Name *</label>
              <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Anna Nagar Branch" className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Code</label>
              <input type="text" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="BR-02" className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono uppercase" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
              <input type="text" value={city} onChange={(e) => setCity(e.target.value)} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">State</label>
              <input type="text" value={stateName} onChange={(e) => setStateName(e.target.value)} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
            <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
            <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs" />
          </div>
          <button type="submit" className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold">
            Create Outlet
          </button>
        </form>
      </Modal>
    </div>
  );
};

export default OutletsPage;
