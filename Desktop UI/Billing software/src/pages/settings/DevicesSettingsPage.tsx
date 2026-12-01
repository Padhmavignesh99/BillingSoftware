import React, { useEffect, useState } from 'react';
import {
  Cpu,
  Barcode,
  Scale,
  Monitor,
  DollarSign,
  Coins,
  Plus,
  Trash2,
  CheckCircle2,
  Save,
  RefreshCw,
} from 'lucide-react';
import { api } from '../../services/apiClient';
import { useStore } from '../../store/useStore';
import { useToast } from '../../components/common/Toast';
import { posHardwareService } from '../../services/posHardwareService';
import { Badge } from '../../components/ui/Badge';

export const DevicesSettingsPage: React.FC = () => {
  const { showToast } = useToast();
  const { setActiveCurrency } = useStore();

  const [tab, setTab] = useState<'devices' | 'currency'>('devices');
  const [settings, setSettings] = useState<any>({
    enableBarcodeScanner: true,
    barcodeInputMode: 1,
    enableWeighingScale: true,
    weighingScalePort: 'COM3',
    weighingScaleBaudRate: 9600,
    enableCashDrawer: true,
    cashDrawerPort: 'Printer-RJ11',
    autoOpenDrawerOnCash: true,
    enablePoleDisplay: true,
  });
  const [saving, setSaving] = useState(false);
  const [scaleStatus, setScaleStatus] = useState<string>('Idle');

  // Currencies state
  const [currencies, setCurrencies] = useState<any[]>([]);
  const [curCode, setCurCode] = useState('');
  const [curName, setCurName] = useState('');
  const [curSymbol, setCurSymbol] = useState('');
  const [curRate, setCurRate] = useState('1');

  const loadAll = async () => {
    try {
      const [s, curs] = await Promise.all([
        api.devices.getSettings().catch(() => null),
        api.currencies.list().catch(() => []),
      ]);
      if (s) setSettings((prev: any) => ({ ...prev, ...s }));
      if (curs) setCurrencies(curs);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleSaveDevices = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.devices.updateSettings({
        enableBarcodeScanner: settings.enableBarcodeScanner,
        enableWeighingScale: settings.enableWeighingScale,
        weighingScalePort: settings.weighingScalePort,
        weighingScaleBaudRate: Number(settings.weighingScaleBaudRate) || 9600,
        enableCashDrawer: settings.enableCashDrawer,
        cashDrawerPort: settings.cashDrawerPort,
      });
      showToast('Device settings saved', 'success');
    } catch (err: any) {
      showToast(err.message || 'Saved locally (API unavailable)', 'info');
    } finally {
      setSaving(false);
    }
  };

  const handleTestScale = async () => {
    setScaleStatus('Waiting for scale...');
    try {
      const weight = await posHardwareService.connectWeighingScale(Number(settings.weighingScaleBaudRate) || 9600);
      setScaleStatus(`Connected — ${weight.toFixed(3)} kg`);
      showToast(`Scale reading: ${weight.toFixed(3)} kg`, 'success');
    } catch (err: any) {
      setScaleStatus('Not connected');
      showToast(err.message || 'Could not connect scale', 'warning');
    }
  };

  const handleSaveCurrency = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!curCode || !curName || !curSymbol) return;
    try {
      await api.currencies.save({
        code: curCode.toUpperCase(),
        name: curName,
        symbol: curSymbol,
        exchangeRate: Number(curRate) || 1,
        isBase: false,
      });
      setCurCode('');
      setCurName('');
      setCurSymbol('');
      setCurRate('1');
      showToast('Currency saved', 'success');
      const list = await api.currencies.list();
      setCurrencies(list || []);
    } catch (err: any) {
      showToast(err.message || 'Could not save currency', 'error');
    }
  };

  return (
    <div className="space-y-6 w-full">
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
            <Cpu className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">POS Hardware Devices & Multi-Currency</h1>
            <p className="text-xs text-slate-500">Configure barcode scanners, weighing scales, pole display, cash drawer & foreign currencies</p>
          </div>
        </div>
        <div className="flex bg-slate-100 p-1 rounded-xl">
          <button
            onClick={() => setTab('devices')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold ${tab === 'devices' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'}`}
          >
            Hardware Peripherals
          </button>
          <button
            onClick={() => setTab('currency')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold ${tab === 'currency' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'}`}
          >
            Multi-Currency
          </button>
        </div>
      </div>

      {tab === 'devices' ? (
        <form onSubmit={handleSaveDevices} className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Barcode Scanner */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Barcode className="w-5 h-5 text-indigo-600" />
                <h2 className="text-sm font-bold text-slate-900">Barcode Scanner (USB / Bluetooth HID)</h2>
              </div>
              <input
                type="checkbox"
                checked={!!settings.enableBarcodeScanner}
                onChange={(e) => setSettings({ ...settings, enableBarcodeScanner: e.target.checked })}
                className="w-4 h-4 accent-indigo-600"
              />
            </div>
            <p className="text-xs text-slate-500">
              Global keyboard-wedge listener automatically captures fast barcode scans across the POS billing screen without focusing the search bar.
            </p>
          </div>

          {/* Weighing Scale */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Scale className="w-5 h-5 text-amber-600" />
                <h2 className="text-sm font-bold text-slate-900">Electronic Weighing Scale (Web Serial)</h2>
              </div>
              <input
                type="checkbox"
                checked={!!settings.enableWeighingScale}
                onChange={(e) => setSettings({ ...settings, enableWeighingScale: e.target.checked })}
                className="w-4 h-4 accent-indigo-600"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Serial Port</label>
                <input
                  type="text"
                  value={settings.weighingScalePort || ''}
                  onChange={(e) => setSettings({ ...settings, weighingScalePort: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Baud Rate</label>
                <select
                  value={settings.weighingScaleBaudRate || 9600}
                  onChange={(e) => setSettings({ ...settings, weighingScaleBaudRate: Number(e.target.value) })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
                >
                  <option value={9600}>9600 (CAS / Standard)</option>
                  <option value={4800}>4800</option>
                  <option value={19200}>19200</option>
                  <option value={115200}>115200</option>
                </select>
              </div>
            </div>
            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-slate-500">Status: {scaleStatus}</span>
              <button
                type="button"
                onClick={handleTestScale}
                className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-xs font-bold"
              >
                Test Web Serial Scale
              </button>
            </div>
          </div>

          {/* Pole Display */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Monitor className="w-5 h-5 text-emerald-600" />
                <h2 className="text-sm font-bold text-slate-900">Customer Pole Display (2nd Screen / VFD)</h2>
              </div>
              <input
                type="checkbox"
                checked={!!settings.enablePoleDisplay}
                onChange={(e) => setSettings({ ...settings, enablePoleDisplay: e.target.checked })}
                className="w-4 h-4 accent-indigo-600"
              />
            </div>
            <p className="text-xs text-slate-500">
              Show real-time scanned items, totals, and change due to the customer on a second monitor or USB VFD pole display.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => window.open('/pole-display', 'MasterBillingPoleDisplay', 'width=1024,height=720')}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold"
              >
                Open Customer Display Window
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await posHardwareService.connectPoleDisplaySerial();
                    showToast('Serial VFD Pole Display connected', 'success');
                  } catch (err: any) {
                    showToast(err.message || 'Web Serial connection cancelled', 'warning');
                  }
                }}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold"
              >
                Connect USB VFD Display
              </button>
            </div>
          </div>

          {/* Cash Drawer */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <DollarSign className="w-5 h-5 text-sky-600" />
                <h2 className="text-sm font-bold text-slate-900">ESC/POS Cash Drawer</h2>
              </div>
              <input
                type="checkbox"
                checked={!!settings.enableCashDrawer}
                onChange={(e) => setSettings({ ...settings, enableCashDrawer: e.target.checked })}
                className="w-4 h-4 accent-indigo-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Drawer Port / Trigger Path</label>
              <input
                type="text"
                value={settings.cashDrawerPort || ''}
                onChange={(e) => setSettings({ ...settings, cashDrawerPort: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={async () => {
                  await posHardwareService.openCashDrawer('Settings Hardware Test');
                  showToast('Open command sent to cash drawer', 'info');
                }}
                className="px-3.5 py-2 bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 rounded-xl text-xs font-bold"
              >
                Test Open Cash Drawer
              </button>
            </div>
          </div>

          <div className="lg:col-span-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-2"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Device Configuration'}</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Add Currency */}
          <div className="lg:col-span-4 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs space-y-4">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Coins className="w-4 h-4 text-indigo-600" /> Add / Update Currency
            </h2>
            <form onSubmit={handleSaveCurrency} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Code *</label>
                  <input type="text" required maxLength={5} placeholder="USD" value={curCode} onChange={(e) => setCurCode(e.target.value.toUpperCase())} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono uppercase" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Symbol *</label>
                  <input type="text" required maxLength={5} placeholder="$" value={curSymbol} onChange={(e) => setCurSymbol(e.target.value)} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Currency Name *</label>
                <input type="text" required placeholder="US Dollar" value={curName} onChange={(e) => setCurName(e.target.value)} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Exchange Rate (1 Base = ?)</label>
                <input type="number" step="0.0001" required value={curRate} onChange={(e) => setCurRate(e.target.value)} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-bold" />
              </div>
              <button type="submit" className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5">
                <Plus className="w-4 h-4" /> Save Currency
              </button>
            </form>
          </div>

          {/* Currency List */}
          <div className="lg:col-span-8 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Configured Currencies</h2>
              <button onClick={() => void loadAll()} className="text-xs font-bold text-indigo-600 flex items-center gap-1">
                <RefreshCw className="w-3.5 h-3.5" /> Refresh
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {currencies.map((c) => (
                <div key={c.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-black text-slate-900">{c.code} ({c.symbol})</span>
                      {c.isBase && <Badge variant="success" size="sm">Base Currency</Badge>}
                    </div>
                    <p className="text-xs text-slate-500">{c.name} • Rate: 1 Base = {c.exchangeRate} {c.code}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {!c.isBase && (
                      <button
                        onClick={async () => {
                          await api.currencies.setBase(c.id);
                          setActiveCurrency({ code: c.code, symbol: c.symbol, exchangeRate: 1 });
                          showToast(`${c.code} set as base currency`, 'success');
                          const list = await api.currencies.list();
                          setCurrencies(list || []);
                        }}
                        className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-[11px] font-bold flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3 h-3" /> Set Base
                      </button>
                    )}
                    {!c.isBase && (
                      <button
                        onClick={async () => {
                          await api.currencies.delete(c.id);
                          const list = await api.currencies.list();
                          setCurrencies(list || []);
                        }}
                        className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DevicesSettingsPage;
