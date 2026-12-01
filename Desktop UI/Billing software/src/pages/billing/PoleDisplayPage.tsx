import React, { useEffect, useState } from 'react';
import { Monitor, ShoppingBag, CheckCircle2 } from 'lucide-react';
import { posHardwareService, type PoleDisplayState } from '../../services/posHardwareService';

export const PoleDisplayPage: React.FC = () => {
  const [state, setState] = useState<PoleDisplayState | null>(() => posHardwareService.getLastPoleState());

  useEffect(() => {
    const unsub = posHardwareService.subscribePoleDisplay((next) => setState(next));
    return unsub;
  }, []);

  const sym = state?.currencySymbol || '₹';

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col justify-between p-6 sm:p-10 font-sans select-none">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-5">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-emerald-600 flex items-center justify-center shadow-lg shadow-emerald-600/30">
            <ShoppingBag className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-black tracking-tight">{state?.storeName || 'Master Billing POS'}</h1>
            <p className="text-xs text-slate-400 flex items-center gap-1.5">
              <Monitor className="w-3.5 h-3.5 text-emerald-400" />
              Customer Facing Display
            </p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-xs uppercase tracking-wider text-slate-400">Customer</p>
          <p className="text-lg font-bold text-emerald-400">{state?.customerName || 'Walk-in Customer'}</p>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-0">
        {/* Itemized Bill */}
        <div className="lg:col-span-8 bg-slate-900/90 border border-slate-800 rounded-3xl p-6 flex flex-col">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400 mb-4">
            Scanned Items ({state?.items?.length || 0})
          </h2>
          {!state || state.items.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-500 py-16">
              <ShoppingBag className="w-16 h-16 stroke-1 mb-3 text-slate-700" />
              <p className="text-xl font-bold text-slate-300">Welcome!</p>
              <p className="text-sm text-slate-500 mt-1">Your items will appear here as they are scanned.</p>
            </div>
          ) : (
            <div className="space-y-2.5 overflow-y-auto flex-1 pr-2">
              {state.items.map((item, idx) => (
                <div
                  key={`${item.name}-${idx}`}
                  className="flex items-center justify-between p-4 rounded-2xl bg-slate-800/70 border border-slate-700/60"
                >
                  <div>
                    <p className="text-base font-bold text-white">{item.name}</p>
                    <p className="text-xs text-slate-400 font-mono">
                      {sym}{item.price.toFixed(2)} × {item.qty}
                    </p>
                  </div>
                  <p className="text-lg font-black text-emerald-400 font-mono">
                    {sym}{item.total.toFixed(2)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Totals Panel */}
        <div className="lg:col-span-4 bg-gradient-to-br from-slate-900 to-slate-900/70 border border-slate-800 rounded-3xl p-6 flex flex-col justify-between">
          <div className="space-y-4">
            {state?.lastScannedItem && (
              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30">
                <p className="text-[11px] uppercase tracking-wider text-emerald-400 font-bold">Last Scanned</p>
                <p className="text-base font-bold text-white mt-0.5 truncate">{state.lastScannedItem}</p>
              </div>
            )}

            <div className="space-y-3 pt-2 text-sm">
              <div className="flex justify-between text-slate-300">
                <span>Subtotal</span>
                <span className="font-mono font-semibold">{sym}{(state?.subtotal ?? 0).toFixed(2)}</span>
              </div>
              {(state?.discount ?? 0) > 0 && (
                <div className="flex justify-between text-emerald-400">
                  <span>Discount</span>
                  <span className="font-mono font-semibold">-{sym}{(state?.discount ?? 0).toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-300">
                <span>GST / Tax</span>
                <span className="font-mono font-semibold">{sym}{(state?.tax ?? 0).toFixed(2)}</span>
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-slate-800 mt-6">
            {state?.status === 'paid' ? (
              <div className="p-5 rounded-2xl bg-emerald-600/20 border border-emerald-500/40 space-y-2">
                <div className="flex items-center gap-2 text-emerald-400 font-bold">
                  <CheckCircle2 className="w-5 h-5" />
                  <span>Payment Received</span>
                </div>
                <div className="flex justify-between text-sm text-slate-200">
                  <span>Amount Paid</span>
                  <span className="font-mono font-bold">{sym}{(state.amountReceived ?? 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-xl font-black text-emerald-300">
                  <span>Change Due</span>
                  <span className="font-mono">{sym}{(state.changeDue ?? 0).toFixed(2)}</span>
                </div>
              </div>
            ) : (
              <div>
                <p className="text-xs uppercase tracking-widest text-slate-400 font-bold">Total Payable</p>
                <p className="text-5xl font-black text-emerald-400 tracking-tight font-mono mt-1">
                  {sym}{(state?.grandTotal ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="text-center text-xs text-slate-500 pt-4 border-t border-slate-900">
        Thank you for shopping with {state?.storeName || 'us'}!
      </div>
    </div>
  );
};

export default PoleDisplayPage;
