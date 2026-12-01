import { api } from './apiClient';

export interface OfflineTransactionRecord {
  clientTransactionId: string;
  createdOfflineAt: string;
  customerName: string;
  totalAmount: number;
  paymentMethodName: string;
  invoicePayload: any;
  status: 'pending' | 'synced' | 'failed';
  error?: string;
}

const DB_NAME = 'master_billing_pos_db';
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('products')) {
        db.createObjectStore('products', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('customers')) {
        db.createObjectStore('customers', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('heldBills')) {
        db.createObjectStore('heldBills', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('pendingTransactions')) {
        db.createObjectStore('pendingTransactions', { keyPath: 'clientTransactionId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function putAll(storeName: string, items: any[]): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    store.clear();
    for (const item of items) {
      if (item && item.id != null) store.put(item);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getAll<T = any>(storeName: string): Promise<T[]> {
  if (typeof indexedDB === 'undefined') return [];
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error);
  });
}

export const offlineDb = {
  async cacheCatalog(products: any[], customers: any[]): Promise<void> {
    try {
      await Promise.all([
        putAll('products', products),
        putAll('customers', customers),
      ]);
    } catch {
      // ignore IndexedDB errors in restricted contexts
    }
  },

  async getCachedProducts(): Promise<any[]> {
    try {
      return await getAll('products');
    } catch {
      return [];
    }
  },

  async getCachedCustomers(): Promise<any[]> {
    try {
      return await getAll('customers');
    } catch {
      return [];
    }
  },

  async saveHeldBills(bills: any[]): Promise<void> {
    try {
      await putAll('heldBills', bills);
    } catch {
      // ignore
    }
  },

  async getHeldBills(): Promise<any[]> {
    try {
      return await getAll('heldBills');
    } catch {
      return [];
    }
  },

  async queueOfflineTransaction(record: OfflineTransactionRecord): Promise<void> {
    if (typeof indexedDB === 'undefined') return;
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('pendingTransactions', 'readwrite');
      tx.objectStore('pendingTransactions').put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  async getPendingTransactions(): Promise<OfflineTransactionRecord[]> {
    try {
      const all = await getAll<OfflineTransactionRecord>('pendingTransactions');
      return all.filter((x) => x.status !== 'synced');
    } catch {
      return [];
    }
  },

  async removePendingTransaction(clientTransactionId: string): Promise<void> {
    if (typeof indexedDB === 'undefined') return;
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('pendingTransactions', 'readwrite');
      tx.objectStore('pendingTransactions').delete(clientTransactionId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  async syncPendingTransactions(): Promise<{ synced: number; failed: number }> {
    const pending = await this.getPendingTransactions();
    if (pending.length === 0) return { synced: 0, failed: 0 };

    const payload = pending.map((p) => ({
      clientTransactionId: p.clientTransactionId,
      createdOfflineAt: p.createdOfflineAt,
      invoice: p.invoicePayload,
    }));

    const results = await api.offlineSync.syncBatch(payload);
    let synced = 0;
    let failed = 0;

    for (const r of results || []) {
      if (r.success) {
        await this.removePendingTransaction(r.clientTransactionId);
        synced++;
      } else {
        failed++;
      }
    }
    return { synced, failed };
  },
};
