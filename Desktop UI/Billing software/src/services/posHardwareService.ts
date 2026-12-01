import { api } from './apiClient';

export interface PoleDisplayState {
  storeName: string;
  customerName: string;
  items: { name: string; qty: number; price: number; total: number }[];
  subtotal: number;
  discount: number;
  tax: number;
  grandTotal: number;
  currencySymbol: string;
  lastScannedItem?: string;
  status: 'idle' | 'billing' | 'paid';
  amountReceived?: number;
  changeDue?: number;
  updatedAt: string;
}

const POLE_CHANNEL = 'master_billing_pole_display';
const POLE_STORAGE_KEY = 'master_billing_pole_state';

let scalePort: any = null;
let polePort: any = null;

export const posHardwareService = {
  isWebSerialSupported(): boolean {
    return typeof navigator !== 'undefined' && 'serial' in navigator;
  },

  /**
   * Connects to a digital weighing scale via Web Serial API (CAS / Mettler Toledo ASCII frames)
   * and invokes onWeight when a stable numeric weight (in kg) is parsed.
   */
  async connectWeighingScale(baudRate = 9600): Promise<number> {
    if (!this.isWebSerialSupported()) {
      throw new Error('Web Serial API is not supported in this browser. Use Chrome or Edge.');
    }
    const nav = navigator as any;
    if (!scalePort) {
      scalePort = await nav.serial.requestPort();
      await scalePort.open({ baudRate });
    }
    const reader = scalePort.readable.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    try {
      const deadline = Date.now() + 4000;
      while (Date.now() < deadline) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value) {
          buffer += decoder.decode(value, { stream: true });
          // Parse standard CAS/Mettler frames like "ST,GS,+  1.250kg" or "001.250"
          const match = buffer.match(/(\d+(?:\.\d{1,3})?)\s*(?:kg|g)?/i);
          if (match && parseFloat(match[1]) > 0) {
            return parseFloat(match[1]);
          }
        }
      }
      throw new Error('Timed out waiting for weight reading from serial scale.');
    } finally {
      reader.releaseLock();
    }
  },

  /**
   * Connects to a VFD 2x20 Customer Pole Display over Web Serial.
   */
  async connectPoleDisplaySerial(baudRate = 9600): Promise<boolean> {
    if (!this.isWebSerialSupported()) {
      throw new Error('Web Serial API is not supported in this browser.');
    }
    const nav = navigator as any;
    polePort = await nav.serial.requestPort();
    await polePort.open({ baudRate });
    return true;
  },

  async writePoleSerial(line1: string, line2: string): Promise<void> {
    if (!polePort?.writable) return;
    const pad = (s: string) => s.slice(0, 20).padEnd(20, ' ');
    const payload = new TextEncoder().encode(`\x0C${pad(line1)}${pad(line2)}`);
    const writer = polePort.writable.getWriter();
    try {
      await writer.write(payload);
    } finally {
      writer.releaseLock();
    }
  },

  /**
   * Broadcasts current POS cart to the Customer-Facing Pole Display window (/pole-display)
   * AND writes to serial VFD if connected.
   */
  updatePoleDisplay(state: PoleDisplayState): void {
    try {
      localStorage.setItem(POLE_STORAGE_KEY, JSON.stringify(state));
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel(POLE_CHANNEL);
        ch.postMessage(state);
        ch.close();
      }
      if (polePort?.writable) {
        const l1 = state.lastScannedItem || state.storeName;
        const l2 =
          state.status === 'paid'
            ? `PAID  CHG:${state.currencySymbol}${(state.changeDue ?? 0).toFixed(2)}`
            : `TOTAL: ${state.currencySymbol}${state.grandTotal.toFixed(2)}`;
        void this.writePoleSerial(l1, l2);
      }
    } catch {
      // ignore broadcast errors
    }
  },

  getLastPoleState(): PoleDisplayState | null {
    try {
      const raw = localStorage.getItem(POLE_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as PoleDisplayState) : null;
    } catch {
      return null;
    }
  },

  subscribePoleDisplay(cb: (state: PoleDisplayState) => void): () => void {
    let ch: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      ch = new BroadcastChannel(POLE_CHANNEL);
      ch.onmessage = (e) => {
        if (e.data) cb(e.data as PoleDisplayState);
      };
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key === POLE_STORAGE_KEY && e.newValue) {
        try {
          cb(JSON.parse(e.newValue));
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      ch?.close();
      window.removeEventListener('storage', onStorage);
    };
  },

  /**
   * Triggers ESC/POS Cash Drawer kick command via backend API and optional Web Serial printer port.
   */
  async openCashDrawer(reason = 'POS Cash Sale', invoiceId?: number): Promise<void> {
    try {
      await api.devices.openCashDrawer({ reason, invoiceId });
    } catch {
      // Ignore if offline or no backend printer configured
    }
  },
};
