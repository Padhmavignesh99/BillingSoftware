import React, { useEffect, useState } from 'react';
import { Layers, Plus, Trash2, AlertTriangle, Search } from 'lucide-react';
import { api } from '../../services/apiClient';
import { useStore } from '../../store/useStore';
import { useToast } from '../../components/common/Toast';
import { Modal } from '../../components/ui/Modal';
import { Badge } from '../../components/ui/Badge';

export const BatchTrackingPage: React.FC = () => {
  const { products, branches } = useStore();
  const { showToast } = useToast();

  const [batches, setBatches] = useState<any[]>([]);
  const [filter, setFilter] = useState<'all' | 'expiring'>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  const [productId, setProductId] = useState('');
  const [branchId, setBranchId] = useState('');
  const [batchCode, setBatchCode] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [manufactureDate, setManufactureDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [quantity, setQuantity] = useState('10');
  const [costPrice, setCostPrice] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const list = filter === 'expiring'
        ? await api.productBatches.expiring(30)
        : await api.productBatches.list(undefined, true);
      setBatches(list || []);
    } catch {
      setBatches([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.productBatches.create({
        productId: Number(productId || products[0]?.id),
        branchId: branchId && /^\d+$/.test(branchId) ? Number(branchId) : null,
        batchCode,
        serialNumber: serialNumber || null,
        manufactureDate: manufactureDate || null,
        expiryDate: expiryDate || null,
        quantity: Number(quantity) || 0,
        costPrice: Number(costPrice) || 0,
        sellingPrice: sellingPrice ? Number(sellingPrice) : null,
      });
      setShowModal(false);
      setBatchCode('');
      setSerialNumber('');
      showToast('Batch added', 'success');
      await load();
    } catch (err: any) {
      showToast(err.message || 'Could not create batch', 'error');
    }
  };

  const filtered = batches.filter((b) => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      (b.productName || '').toLowerCase().includes(q) ||
      (b.batchCode || '').toLowerCase().includes(q) ||
      (b.serialNumber || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6 w-full">
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center">
            <Layers className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Batch & Serial Number Tracking (FEFO)</h1>
            <p className="text-xs text-slate-500">Track lot numbers, IMEI/serials, manufacturing & expiry dates with First-Expired-First-Out billing</p>
          </div>
        </div>
        <button
          onClick={() => {
            if (!productId && products[0]) setProductId(products[0].id);
            setShowModal(true);
          }}
          className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Add Batch / Serial
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            onClick={() => setFilter('all')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold ${filter === 'all' ? 'bg-indigo-600 text-white' : 'bg-white border border-slate-200 text-slate-600'}`}
          >
            All Batches
          </button>
          <button
            onClick={() => setFilter('expiring')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
              filter === 'expiring' ? 'bg-amber-600 text-white' : 'bg-white border border-slate-200 text-amber-700'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" /> Expiring Within 30 Days
          </button>
        </div>

        <div className="relative w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search batch, serial, product..."
            className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium"
          />
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
              <th className="py-3 px-4">Product</th>
              <th className="py-3 px-4">Batch Code</th>
              <th className="py-3 px-4">Serial / IMEI</th>
              <th className="py-3 px-4">Expiry</th>
              <th className="py-3 px-4">Stock Qty</th>
              <th className="py-3 px-4">Cost / Sell</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {loading ? (
              <tr><td colSpan={7} className="py-8 text-center text-slate-400">Loading batches...</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={7} className="py-8 text-center text-slate-400">No batches found.</td></tr>
            ) : (
              filtered.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-semibold text-slate-900">{b.productName}</td>
                  <td className="py-3 px-4 font-mono font-bold text-indigo-700">{b.batchCode}</td>
                  <td className="py-3 px-4 font-mono text-slate-600">{b.serialNumber || '—'}</td>
                  <td className="py-3 px-4">
                    {b.expiryDate ? (
                      <Badge variant={b.isExpired ? 'danger' : (b.daysToExpiry ?? 99) <= 30 ? 'warning' : 'success'} size="sm">
                        {new Date(b.expiryDate).toLocaleDateString()} ({b.daysToExpiry}d)
                      </Badge>
                    ) : (
                      <span className="text-slate-400">No expiry</span>
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono font-bold">{b.quantity} / {b.initialQuantity}</td>
                  <td className="py-3 px-4 font-mono">₹{b.costPrice} / ₹{b.sellingPrice ?? 'Default'}</td>
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={async () => {
                        await api.productBatches.delete(b.id);
                        showToast('Batch deleted', 'info');
                        void load();
                      }}
                      className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title="Add Product Batch / Serial" maxWidth="lg">
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Product *</label>
              <select
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Branch</label>
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
              >
                <option value="">All / Default</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Batch Code *</label>
              <input
                type="text"
                required
                value={batchCode}
                onChange={(e) => setBatchCode(e.target.value)}
                placeholder="e.g. LOT-2026-A1"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Serial / IMEI (Optional)</label>
              <input
                type="text"
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                placeholder="Optional unique serial"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Manufacture Date</label>
              <input type="date" value={manufactureDate} onChange={(e) => setManufactureDate(e.target.value)} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Expiry Date</label>
              <input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Quantity *</label>
              <input type="number" required min="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-bold" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Batch Cost / Selling Price</label>
              <div className="grid grid-cols-2 gap-2">
                <input type="number" placeholder="Cost ₹" value={costPrice} onChange={(e) => setCostPrice(e.target.value)} className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono" />
                <input type="number" placeholder="Sell ₹" value={sellingPrice} onChange={(e) => setSellingPrice(e.target.value)} className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono" />
              </div>
            </div>
          </div>
          <button type="submit" className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold">
            Save Batch Record
          </button>
        </form>
      </Modal>
    </div>
  );
};

export default BatchTrackingPage;
