import React, { useEffect, useState } from 'react';
import { PackageOpen, Plus, Trash2, Tag } from 'lucide-react';
import { api } from '../../services/apiClient';
import { useStore } from '../../store/useStore';
import { useToast } from '../../components/common/Toast';
import { Modal } from '../../components/ui/Modal';
import { Badge } from '../../components/ui/Badge';

export const BundlesPage: React.FC = () => {
  const { products } = useStore();
  const { showToast } = useToast();

  const [bundles, setBundles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [bundlePrice, setBundlePrice] = useState('');
  const [items, setItems] = useState<{ productId: string; quantity: number }[]>([]);

  const loadBundles = async () => {
    setLoading(true);
    try {
      const list = await api.productBundles.list();
      setBundles(list || []);
    } catch {
      setBundles([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadBundles();
  }, []);

  const regularTotal = items.reduce((sum, it) => {
    const p = products.find((pr) => pr.id === it.productId);
    return sum + (p?.sellingPrice || 0) * it.quantity;
  }, 0);

  const handleAddLine = () => {
    const first = products[0];
    if (!first) return;
    setItems([...items, { productId: first.id, quantity: 1 }]);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) {
      showToast('Add at least one component product', 'warning');
      return;
    }
    try {
      await api.productBundles.create({
        name,
        sku: sku || undefined,
        barcode: barcode || undefined,
        bundlePrice: Number(bundlePrice) || 0,
        items: items.map((i) => ({ productId: Number(i.productId), quantity: i.quantity })),
      });
      setShowModal(false);
      setName('');
      setSku('');
      setBarcode('');
      setBundlePrice('');
      setItems([]);
      showToast('Bundle created successfully', 'success');
      await loadBundles();
    } catch (err: any) {
      showToast(err.message || 'Could not create bundle', 'error');
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api.productBundles.delete(id);
      showToast('Bundle deleted', 'info');
      await loadBundles();
    } catch (err: any) {
      showToast(err.message || 'Delete failed', 'error');
    }
  };

  return (
    <div className="space-y-6 w-full">
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
            <PackageOpen className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Product Bundles & Combo Packs</h1>
            <p className="text-xs text-slate-500">Group multiple items into discounted combos that auto-deduct component stock on sale</p>
          </div>
        </div>
        <button
          onClick={() => {
            if (items.length === 0 && products[0]) setItems([{ productId: products[0].id, quantity: 1 }]);
            setShowModal(true);
          }}
          className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Create Bundle
        </button>
      </div>

      {loading ? (
        <div className="p-10 text-center text-xs text-slate-400">Loading bundles...</div>
      ) : bundles.length === 0 ? (
        <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center">
          <PackageOpen className="w-12 h-12 mx-auto text-slate-300 mb-3" />
          <p className="text-sm font-semibold text-slate-700">No bundles created yet</p>
          <p className="text-xs text-slate-400 mt-1">Create combo kits (e.g., Festive Hamper, Breakfast Pack) to sell fast at the POS counter.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {bundles.map((b) => (
            <div key={b.id} className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-mono text-slate-400">{b.sku}</span>
                  <Badge variant={b.availableBundleStock > 0 ? 'success' : 'danger'} size="sm">
                    {b.availableBundleStock} packs available
                  </Badge>
                </div>
                <h3 className="text-base font-bold text-slate-900">{b.name}</h3>
                {b.barcode && (
                  <p className="text-[11px] font-mono text-slate-500 flex items-center gap-1 mt-0.5">
                    <Tag className="w-3 h-3" /> {b.barcode}
                  </p>
                )}
                <div className="mt-3 space-y-1 bg-slate-50 p-3 rounded-xl border border-slate-100">
                  {(b.items || []).map((it: any) => (
                    <div key={it.id} className="flex justify-between text-xs text-slate-700">
                      <span>{it.quantity} × {it.productName}</span>
                      <span className="font-mono text-slate-500">₹{(it.unitPrice * it.quantity).toFixed(0)}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                <div>
                  <span className="text-lg font-black text-indigo-700">₹{b.bundlePrice}</span>
                  {b.savings > 0 && (
                    <span className="ml-2 text-[11px] font-bold text-emerald-600">Save ₹{b.savings.toFixed(0)}</span>
                  )}
                </div>
                <button
                  onClick={() => void handleDelete(b.id)}
                  className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title="Create Product Bundle" maxWidth="lg">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Bundle Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Grocery Essentials Combo"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">SKU</label>
              <input
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="Auto-generated if blank"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Barcode</label>
              <input
                type="text"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700">Component Products</label>
              <button type="button" onClick={handleAddLine} className="text-xs font-bold text-indigo-600 hover:underline">
                + Add Component
              </button>
            </div>
            {items.map((it, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <select
                  value={it.productId}
                  onChange={(e) => {
                    const next = [...items];
                    next[idx].productId = e.target.value;
                    setItems(next);
                  }}
                  className="flex-1 px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (₹{p.sellingPrice})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min="1"
                  step="0.5"
                  value={it.quantity}
                  onChange={(e) => {
                    const next = [...items];
                    next[idx].quantity = Number(e.target.value) || 1;
                    setItems(next);
                  }}
                  className="w-20 px-2.5 py-2 bg-white border border-slate-200 rounded-lg text-xs font-bold text-center"
                />
                <button
                  type="button"
                  onClick={() => setItems(items.filter((_, i) => i !== idx))}
                  className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
            <div>
              <p className="text-[11px] text-slate-500">Regular Components Total: ₹{regularTotal.toFixed(2)}</p>
            </div>
            <div className="w-40">
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Bundle Price (₹) *</label>
              <input
                type="number"
                required
                min="1"
                value={bundlePrice}
                onChange={(e) => setBundlePrice(e.target.value)}
                className="w-full px-3 py-1.5 bg-white border border-indigo-300 rounded-lg text-sm font-black font-mono"
              />
            </div>
          </div>

          <button type="submit" className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold">
            Save Product Bundle
          </button>
        </form>
      </Modal>
    </div>
  );
};

export default BundlesPage;
