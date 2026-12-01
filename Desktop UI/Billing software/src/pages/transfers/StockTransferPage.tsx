import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, Plus, CheckCircle2, Truck } from 'lucide-react';
import { api } from '../../services/apiClient';
import { useStore } from '../../store/useStore';
import { useToast } from '../../components/common/Toast';
import { Modal } from '../../components/ui/Modal';
import { Badge } from '../../components/ui/Badge';

export const StockTransferPage: React.FC = () => {
  const { products, branches, warehouses } = useStore();
  const { showToast } = useToast();

  const [transfers, setTransfers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  const [productId, setProductId] = useState('');
  const [fromBranchId, setFromBranchId] = useState('');
  const [toBranchId, setToBranchId] = useState('');
  const [fromWarehouseId, setFromWarehouseId] = useState('');
  const [toWarehouseId, setToWarehouseId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [notes, setNotes] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const list = await api.stockTransfers.list();
      setTransfers(list || []);
    } catch {
      setTransfers([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fromBranchId === toBranchId) {
      showToast('Source and destination branches must be different', 'warning');
      return;
    }
    try {
      await api.stockTransfers.create({
        productId: Number(productId || products[0]?.id),
        fromBranchId: Number(fromBranchId || branches[0]?.id || 1),
        toBranchId: Number(toBranchId || branches[1]?.id || branches[0]?.id || 2),
        fromWarehouseId: fromWarehouseId ? Number(fromWarehouseId) : null,
        toWarehouseId: toWarehouseId ? Number(toWarehouseId) : null,
        quantity: Number(quantity) || 1,
        notes,
      });
      setShowModal(false);
      setNotes('');
      showToast('Stock transfer initiated', 'success');
      await load();
    } catch (err: any) {
      showToast(err.message || 'Transfer creation failed', 'error');
    }
  };

  const handleStatusChange = async (id: number, status: string) => {
    try {
      await api.stockTransfers.updateStatus(id, status);
      showToast(`Transfer marked ${status}`, 'success');
      await load();
    } catch (err: any) {
      showToast(err.message || 'Could not update status', 'error');
    }
  };

  const getBranchName = (id: number) => branches.find((b) => Number(b.id) === id)?.name || `Branch #${id}`;

  return (
    <div className="space-y-6 w-full">
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-sky-100 text-sky-700 flex items-center justify-center">
            <ArrowLeftRight className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Inter-Store Stock Transfers</h1>
            <p className="text-xs text-slate-500">Transfer inventory between branches & warehouses with In-Transit and Received confirmation</p>
          </div>
        </div>
        <button
          onClick={() => {
            if (!productId && products[0]) setProductId(products[0].id);
            if (!fromBranchId && branches[0]) setFromBranchId(branches[0].id);
            if (!toBranchId && branches[1]) setToBranchId(branches[1].id);
            setShowModal(true);
          }}
          className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> New Stock Transfer
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
              <th className="py-3 px-4">Transfer #</th>
              <th className="py-3 px-4">Product</th>
              <th className="py-3 px-4">From → To Branch</th>
              <th className="py-3 px-4">Qty</th>
              <th className="py-3 px-4">Date</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Workflow Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {loading ? (
              <tr><td colSpan={7} className="py-8 text-center text-slate-400">Loading transfers...</td></tr>
            ) : transfers.length === 0 ? (
              <tr><td colSpan={7} className="py-8 text-center text-slate-400">No inter-store transfers yet.</td></tr>
            ) : (
              transfers.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-mono font-bold text-indigo-700">{t.transferNumber}</td>
                  <td className="py-3 px-4 font-semibold text-slate-900">{t.product?.name || `Product #${t.productId}`}</td>
                  <td className="py-3 px-4 text-slate-700">
                    {getBranchName(t.fromBranchId)} <span className="text-slate-400 mx-1">→</span> {getBranchName(t.toBranchId)}
                  </td>
                  <td className="py-3 px-4 font-mono font-bold">{t.quantity}</td>
                  <td className="py-3 px-4 text-slate-500">{new Date(t.transferDate).toLocaleDateString()}</td>
                  <td className="py-3 px-4">
                    <Badge
                      variant={t.status === 'Received' ? 'success' : t.status === 'InTransit' ? 'info' : 'warning'}
                      size="sm"
                    >
                      {t.status}
                    </Badge>
                  </td>
                  <td className="py-3 px-4 text-right space-x-2">
                    {t.status === 'Pending' && (
                      <button
                        onClick={() => void handleStatusChange(t.id, 'InTransit')}
                        className="px-2.5 py-1 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
                      >
                        <Truck className="w-3 h-3" /> Dispatch
                      </button>
                    )}
                    {t.status !== 'Received' && (
                      <button
                        onClick={() => void handleStatusChange(t.id, 'Received')}
                        className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3 h-3" /> Mark Received
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title="Create Inter-Store Stock Transfer" maxWidth="lg">
        <form onSubmit={handleCreate} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Product *</label>
            <select
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.name} (Stock: {p.stock})</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">From Branch *</label>
              <select
                value={fromBranchId}
                onChange={(e) => setFromBranchId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">To Branch *</label>
              <select
                value={toBranchId}
                onChange={(e) => setToBranchId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">From Warehouse</label>
              <select
                value={fromWarehouseId}
                onChange={(e) => setFromWarehouseId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
              >
                <option value="">Any</option>
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">To Warehouse</label>
              <select
                value={toWarehouseId}
                onChange={(e) => setToWarehouseId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
              >
                <option value="">Any</option>
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Quantity *</label>
            <input type="number" required min="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono font-bold" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Transit or challan reference..." className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs" />
          </div>
          <button type="submit" className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold">
            Create Transfer
          </button>
        </form>
      </Modal>
    </div>
  );
};

export default StockTransferPage;
