import React, { useEffect, useState } from 'react';
import { Globe, Plus, CheckCircle2, XCircle, Copy, ShoppingCart } from 'lucide-react';
import { api } from '../../services/apiClient';
import { useStore } from '../../store/useStore';
import { useToast } from '../../components/common/Toast';
import { Modal } from '../../components/ui/Modal';
import { Badge } from '../../components/ui/Badge';

export const OnlineOrdersPage: React.FC = () => {
  const { products, currentTenantId } = useStore();
  const { showToast } = useToast();

  const [orders, setOrders] = useState<any[]>([]);
  const [filter, setFilter] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  const [platform, setPlatform] = useState('Shopify');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [selectedProdId, setSelectedProdId] = useState('');
  const [qty, setQty] = useState('1');

  const load = async () => {
    setLoading(true);
    try {
      const list = await api.ecommerce.listOrders(filter || undefined);
      setOrders(list || []);
    } catch {
      setOrders([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  const webhookUrl = `${window.location.origin}/api/ecommerce/webhook/shopify?tenantId=${currentTenantId.replace(/\D/g, '') || '1'}`;

  const handleCreateTestOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find((p) => p.id === (selectedProdId || products[0]?.id));
    if (!prod) return;
    try {
      await api.ecommerce.createOrder({
        platform,
        customerName,
        customerPhone,
        shippingAddress,
        shippingAmount: 50,
        paymentStatus: 'Paid',
        items: [
          {
            productId: /^\d+$/.test(prod.id) ? Number(prod.id) : null,
            productName: prod.name,
            sku: prod.sku,
            quantity: Number(qty) || 1,
            unitPrice: prod.sellingPrice,
          },
        ],
      });
      setShowModal(false);
      setCustomerName('');
      setCustomerPhone('');
      setShippingAddress('');
      showToast('Online order synced', 'success');
      await load();
    } catch (err: any) {
      showToast(err.message || 'Could not create order', 'error');
    }
  };

  return (
    <div className="space-y-6 w-full">
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <Globe className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">E-Commerce & Omni-Channel Orders</h1>
            <p className="text-xs text-slate-500">Sync orders from Shopify, WooCommerce & Zoho Commerce and fulfill from store stock</p>
          </div>
        </div>
        <button
          onClick={() => {
            if (!selectedProdId && products[0]) setSelectedProdId(products[0].id);
            setShowModal(true);
          }}
          className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Sync / Test Online Order
        </button>
      </div>

      {/* Webhook Endpoint Card */}
      <div className="bg-indigo-50/70 border border-indigo-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-indigo-900">Omni-Channel Webhook Endpoint</p>
          <p className="text-[11px] font-mono text-indigo-700 mt-0.5 break-all">{webhookUrl}</p>
        </div>
        <button
          onClick={() => {
            void navigator.clipboard.writeText(webhookUrl);
            showToast('Webhook URL copied', 'info');
          }}
          className="px-3 py-1.5 bg-white border border-indigo-200 text-indigo-700 rounded-lg text-xs font-bold flex items-center gap-1.5"
        >
          <Copy className="w-3.5 h-3.5" /> Copy URL
        </button>
      </div>

      {/* Status Filter */}
      <div className="flex gap-2">
        {['', 'Pending', 'Fulfilled', 'Cancelled'].map((st) => (
          <button
            key={st || 'all'}
            onClick={() => setFilter(st)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold ${
              filter === st ? 'bg-indigo-600 text-white' : 'bg-white border border-slate-200 text-slate-600'
            }`}
          >
            {st || 'All Orders'}
          </button>
        ))}
      </div>

      {/* Orders Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
              <th className="py-3 px-4">Order #</th>
              <th className="py-3 px-4">Channel</th>
              <th className="py-3 px-4">Customer</th>
              <th className="py-3 px-4">Items</th>
              <th className="py-3 px-4">Total</th>
              <th className="py-3 px-4">Fulfillment</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {loading ? (
              <tr><td colSpan={7} className="py-8 text-center text-slate-400">Loading orders...</td></tr>
            ) : orders.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-slate-400">
                  <ShoppingCart className="w-10 h-10 mx-auto text-slate-200 mb-2" />
                  No online orders received yet.
                </td>
              </tr>
            ) : (
              orders.map((o) => (
                <tr key={o.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-mono font-bold text-indigo-700">{o.orderNumber}</td>
                  <td className="py-3 px-4"><Badge variant="info" size="sm">{o.platform}</Badge></td>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-900">{o.customerName}</p>
                    <p className="text-[10px] text-slate-400">{o.customerPhone}</p>
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    {(o.items || []).map((i: any) => `${i.quantity}× ${i.productName}`).join(', ')}
                  </td>
                  <td className="py-3 px-4 font-mono font-bold">₹{(o.totalAmount ?? 0).toLocaleString()}</td>
                  <td className="py-3 px-4">
                    <Badge
                      variant={o.fulfillmentStatus === 'Fulfilled' ? 'success' : o.fulfillmentStatus === 'Cancelled' ? 'danger' : 'warning'}
                      size="sm"
                    >
                      {o.fulfillmentStatus}
                    </Badge>
                  </td>
                  <td className="py-3 px-4 text-right space-x-1.5">
                    {o.fulfillmentStatus === 'Pending' && (
                      <>
                        <button
                          onClick={async () => {
                            await api.ecommerce.fulfillOrder(o.id);
                            showToast(`Order ${o.orderNumber} fulfilled & billed`, 'success');
                            void load();
                          }}
                          className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3 h-3" /> Fulfill & Bill
                        </button>
                        <button
                          onClick={async () => {
                            await api.ecommerce.cancelOrder(o.id);
                            showToast(`Order ${o.orderNumber} cancelled`, 'info');
                            void load();
                          }}
                          className="px-2 py-1 text-rose-600 hover:bg-rose-50 rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
                        >
                          <XCircle className="w-3 h-3" /> Cancel
                        </button>
                      </>
                    )}
                    {o.invoiceId && (
                      <span className="text-[10px] font-mono text-emerald-700 font-bold">INV #{o.invoiceId}</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title="Simulate / Sync Online Order" maxWidth="md">
        <form onSubmit={handleCreateTestOrder} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Channel Platform</label>
            <select value={platform} onChange={(e) => setPlatform(e.target.value)} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold">
              <option value="Shopify">Shopify</option>
              <option value="WooCommerce">WooCommerce</option>
              <option value="ZohoCommerce">Zoho Commerce</option>
              <option value="Custom">Custom Webstore</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Customer Name *</label>
            <input type="text" required value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
            <input type="text" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Shipping Address</label>
            <input type="text" value={shippingAddress} onChange={(e) => setShippingAddress(e.target.value)} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Product</label>
              <select value={selectedProdId} onChange={(e) => setSelectedProdId(e.target.value)} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold">
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} (₹{p.sellingPrice})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Qty</label>
              <input type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold" />
            </div>
          </div>
          <button type="submit" className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold">
            Create & Sync Order
          </button>
        </form>
      </Modal>
    </div>
  );
};

export default OnlineOrdersPage;
