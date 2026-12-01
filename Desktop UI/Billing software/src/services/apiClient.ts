import type {
  Product,
  Customer,
  Supplier,
  Invoice,
  Purchase,
  Expense,
  NotificationItem,
  BusinessProfile,
  UserStaff,
} from '../types';
import type {
  AuthUser,
  LoginResponse,
  RegisterRequest,
  ProductCategory,
  Brand,
  Unit,
  TaxRate,
  DiscountScheme,
  SalesReturn,
  PurchaseReturn,
  CreditBill,
  CreditBalanceSummary,
  SettleCreditBillDTO,
  ProductMiniStatement,
  ExpiredStockItem,
  Warehouse,
  Branch,
  ExpenseCategory,
  Role,
} from '../types/api';

const API_BASE_URL = (import.meta as any).env?.VITE_API_BASE_URL || '';

// ─── ApiResponse wrapper shape returned by the backend ───────────────────────
interface ApiResponseWrapper<T> {
  success: boolean;
  message?: string;
  data?: T;
  errors?: string[];
  totalCount?: number;
  page?: number;
  pageSize?: number;
}

class ApiService {
  private baseUrl: string = API_BASE_URL.replace(/\/$/, '');
  private token: string | null = null;
  private isOnline: boolean | null = null;

  constructor() {
    this.token = localStorage.getItem('billflow_jwt_token');
  }

  public setBaseUrl(url: string) {
    this.baseUrl = url.replace(/\/$/, '');
  }

  public getBaseUrl(): string {
    return this.baseUrl;
  }

  public setToken(token: string | null) {
    this.token = token;
    if (token) {
      localStorage.setItem('billflow_jwt_token', token);
    } else {
      localStorage.removeItem('billflow_jwt_token');
    }
  }

  public getToken(): string | null {
    return this.token || localStorage.getItem('billflow_jwt_token');
  }

  public hasRole(role: string): boolean {
    const token = this.getToken();
    if (!token) return false;
    try {
      const claims = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      const value = claims.role ?? claims['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'];
      return Array.isArray(value) ? value.includes(role) : value === role;
    } catch {
      return false;
    }
  }

  // ─── Health check via public /health endpoint ─────────────────────────────
  public async checkHealth(): Promise<boolean> {
    try {
      const res = await fetch(`${this.baseUrl}/health`, {
        method: 'GET',
        signal: AbortSignal.timeout(3000),
      });
      this.isOnline = res.ok;
      return this.isOnline;
    } catch {
      this.isOnline = false;
      return false;
    }
  }

  public getOnlineStatus(): boolean | null {
    return this.isOnline;
  }

  private getHeaders(): HeadersInit {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    const token = this.getToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
  }

  /**
   * Core fetch method.
   * The backend wraps every response as ApiResponse<T> = { success, message, data, … }.
   * This method unwraps the `.data` field automatically so callers receive T directly.
   * If the backend returns a non-wrapped response (e.g. the public /health endpoint),
   * the raw body is returned as-is.
   */
  public async request<T = any>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const url = `${this.baseUrl}${endpoint.startsWith('/') ? endpoint : '/' + endpoint}`;
    const headers = { ...this.getHeaders(), ...(options.headers as Record<string, string>) };

    try {
      const response = await fetch(url, {
        ...options,
        headers,
      });

      // Handle empty responses (e.g. 204 No Content)
      const text = await response.text();
      let json: any;
      try {
        json = text ? JSON.parse(text) : {};
      } catch {
        json = {};
      }

      if (!response.ok) {
        if (response.status === 401 && !endpoint.startsWith('/api/auth/')) {
          this.setToken(null);
        }
        // Extract message from ApiResponse wrapper or fallback
        const validationError = json?.errors && !Array.isArray(json.errors)
          ? Object.values(json.errors).flat().join(' ')
          : undefined;
        const msg =
          json?.message ||
          (json?.errors && json.errors[0]) ||
          validationError ||
          json?.title ||
          json?.error ||
          `HTTP error ${response.status}`;
        throw new Error(msg);
      }

      // Unwrap ApiResponse<T> wrapper if present
      // The backend returns: { success: bool, message: string, data: T, ... }
      if (json && typeof json === 'object' && 'success' in json) {
        const wrapped = json as ApiResponseWrapper<T>;
        if (!wrapped.success) {
          throw new Error(wrapped.message || 'API request failed');
        }
        return wrapped.data as T;
      }

      // Non-wrapped response (e.g. health endpoint returns plain object)
      return json as T;
    } catch (err: any) {
      console.warn(`[API Client] ${options.method || 'GET'} ${endpoint} failed:`, err.message);
      throw err;
    }
  }

  private async requestAll<T>(endpoint: string): Promise<T[]> {
    const pageSize = 100;
    const results: T[] = [];
    for (let page = 1; ; page++) {
      const separator = endpoint.includes('?') ? '&' : '?';
      const batch = await this.request<T[]>(`${endpoint}${separator}page=${page}&pageSize=${pageSize}`);
      results.push(...batch);
      if (batch.length < pageSize) return results;
    }
  }

  // ================= 1. AUTHENTICATION API =================
  public auth = {
    register: (data: RegisterRequest) =>
      this.request<LoginResponse>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    login: (credentials: { email: string; password: string }) =>
      this.request<LoginResponse>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(credentials),
      }),

    getProfile: () => this.request<AuthUser>('/api/auth/me'),

    refreshToken: (token: string, refreshToken: string) =>
      this.request<LoginResponse>('/api/auth/refresh-token', {
        method: 'POST',
        body: JSON.stringify({ token, refreshToken }),
      }),

    forgotPassword: (email: string) =>
      this.request<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      }),
  };

  // ================= 2. PRODUCTS & CATALOG API =================
  public products = {
    list: (params?: { category?: string; search?: string }) => {
      const query = new URLSearchParams();
      if (params?.category) query.append('category', params.category);
      if (params?.search) query.append('searchQuery', params.search);
      const qs = query.toString() ? `?${query.toString()}` : '';
      return this.requestAll<Product>(`/api/products${qs}`);
    },

    getById: (id: string) => this.request<Product>(`/api/products/${id}`),

    search: (query: string) =>
      this.request<Product[]>(`/api/products/search?query=${encodeURIComponent(query)}`),

    create: (product: Partial<Product> & { ExpiryDate?: string }) =>
      this.request<Product>('/api/products', {
        method: 'POST',
        body: JSON.stringify(product),
      }),

    update: (id: string, updates: Partial<Product> & { ExpiryDate?: string }) =>
      this.request<Product>(`/api/products/${id}`, {
        method: 'PUT',
        body: JSON.stringify(updates),
      }),

    delete: (id: string) =>
      this.request<{ success: boolean; message?: string }>(`/api/products/${id}`, {
        method: 'DELETE',
      }),

    getCategories: () => this.request<ProductCategory[]>('/api/product-categories'),

    createCategory: (category: Partial<ProductCategory>) =>
      this.request<ProductCategory>('/api/product-categories', {
        method: 'POST',
        body: JSON.stringify(category),
      }),

    getBrands: () => this.request<Brand[]>('/api/brands'),

    createBrand: (name: string) => this.request<Brand>('/api/brands', {
      method: 'POST', body: JSON.stringify({ name }),
    }),

    getUnits: () => this.request<Unit[]>('/api/units'),

    createUnit: (name: string) => this.request<Unit>('/api/units', {
      method: 'POST', body: JSON.stringify({ name, shortName: name }),
    }),

    getTaxRates: () => this.request<TaxRate[]>('/api/tax-rates'),

    createTaxRate: (percentage: number) => this.request<TaxRate>('/api/tax-rates', {
      method: 'POST', body: JSON.stringify({ name: `GST ${percentage}%`, percentage,
        cGSTPercentage: percentage / 2, sGSTPercentage: percentage / 2, iGSTPercentage: percentage }),
    }),

    getDiscounts: () => this.request<DiscountScheme[]>('/api/discounts'),
  };

  // ================= 3. CUSTOMERS API =================
  public customers = {
    list: () => this.requestAll<Customer>('/api/customers'),

    getById: (id: string) => this.request<Customer>(`/api/customers/${id}`),

    create: (customer: Partial<Customer>) =>
      this.request<Customer>('/api/customers', {
        method: 'POST',
        body: JSON.stringify(customer),
      }),

    update: (id: string, customer: Partial<Customer>) =>
      this.request<Customer>(`/api/customers/${id}`, {
        method: 'PUT',
        body: JSON.stringify(customer),
      }),

    recordPayment: (customerId: string, amount: number, notes?: string) =>
      this.request<any>('/api/customer-payments', {
        method: 'POST',
        body: JSON.stringify({ customerId: Number(customerId), amount, paymentMethod: 1, notes }),
      }),
  };

  // ================= 4. SALES / INVOICES API =================
  public invoices = {
    list: () => this.requestAll<Invoice>('/api/invoices'),

    getById: (id: string) => this.request<Invoice>(`/api/invoices/${id}`),

    create: (invoice: Partial<Invoice>) =>
      this.request<Invoice>('/api/invoices', {
        method: 'POST',
        body: JSON.stringify(invoice),
      }),
  };

  // ================= 5. SALES RETURNS API =================
  public salesReturns = {
    list: () => this.request<SalesReturn[]>('/api/sales-returns'),

    create: (returnData: Partial<SalesReturn>) =>
      this.request<SalesReturn>('/api/sales-returns', {
        method: 'POST',
        body: JSON.stringify(returnData),
      }),
  };

  // ================= 6. SUPPLIERS API =================
  public suppliers = {
    list: () => this.requestAll<Supplier>('/api/suppliers'),

    create: (supplier: Partial<Supplier>) =>
      this.request<Supplier>('/api/suppliers', {
        method: 'POST',
        body: JSON.stringify(supplier),
      }),

    update: (id: string, updates: Partial<Supplier>) =>
      this.request<Supplier>(`/api/suppliers/${id}`, {
        method: 'PUT',
        body: JSON.stringify(updates),
      }),
  };

  // ================= 7. PURCHASES API =================
  public purchases = {
    list: () => this.requestAll<Purchase>('/api/purchases'),

    getById: (id: string) => this.request<Purchase>(`/api/purchases/${id}`),

    create: (purchase: Partial<Purchase>) =>
      this.request<Purchase>('/api/purchases', {
        method: 'POST',
        body: JSON.stringify(purchase),
      }),
  };

  // ================= 8. PURCHASE RETURNS API =================
  public purchaseReturns = {
    list: () => this.request<PurchaseReturn[]>('/api/purchase-returns'),

    create: (returnData: Partial<PurchaseReturn>) =>
      this.request<PurchaseReturn>('/api/purchase-returns', {
        method: 'POST',
        body: JSON.stringify(returnData),
      }),
  };

  // ================= 9. CREDIT BILL API (USER-WISE & CUSTOMER) =================
  public creditBills = {
    create: (bill: Partial<CreditBill>) =>
      this.request<CreditBill>('/api/credit-bills', {
        method: 'POST',
        body: JSON.stringify({
          customerId: Number(bill.customerId),
          invoiceId: bill.invoiceId ? Number(bill.invoiceId) : null,
          userId: bill.userId ? Number(bill.userId) : null,
          amount: bill.amount,
          dueDate: bill.dueDate,
          notes: bill.notes,
        }),
      }),

    getByCustomer: (customerId: string) =>
      this.request<CreditBill[]>(`/api/credit-bills/customer/${customerId}`),

    getByUser: (userId: string | number) =>
      this.request<CreditBill[]>(`/api/credit-bills/user/${userId}`),

    getMy: () => this.request<CreditBill[]>('/api/credit-bills/my'),

    getUserBalance: (userId: string | number) =>
      this.request<CreditBalanceSummary>(`/api/credit-bills/user/${userId}/balance`),

    getMyBalance: () => this.request<CreditBalanceSummary>('/api/credit-bills/my/balance'),

    settle: (settleData: SettleCreditBillDTO) =>
      this.request<CreditBill>(
        '/api/credit-bills/settle',
        {
          method: 'POST',
          body: JSON.stringify({
            creditId: Number(settleData.creditBillId),
            paymentAmount: settleData.settleAmount,
            paymentMethod: ({ cash: 1, card: 2, upi: 3, bank_transfer: 4 } as Record<string, number>)[settleData.paymentMethod],
            notes: settleData.notes,
          }),
        }
      ),
  };

  // ================= 10. REPORTS API (14 ENDPOINTS) =================
  public reports = {
    getSales: (params?: { fromDate?: string; toDate?: string }) =>
      this.request<any>('/api/reports/sales'),

    getSalesReturn: () => this.request<any>('/api/reports/sales-return'),

    getPurchase: () => this.request<any>('/api/reports/purchase'),

    getPurchaseReturn: () => this.request<any>('/api/reports/purchase-return'),

    getLowStock: () => this.request<Product[]>('/api/reports/low-stock'),

    getCreditBillAll: () => this.request<CreditBill[]>('/api/reports/credit-bill'),

    getCreditBillByUser: (userId: string | number) =>
      this.request<CreditBill[]>(`/api/reports/credit-bill?userId=${userId}`),

    getMyCreditBill: () => this.request<CreditBill[]>('/api/reports/credit-bill/my'),

    getProductMiniStatement: (productId: string) =>
      this.request<ProductMiniStatement>(`/api/reports/product-mini-statement/${productId}`),

    getProductStock: () => this.request<any>('/api/reports/product-stock'),

    getExpiredStock: () => this.request<ExpiredStockItem[]>('/api/reports/expired-stock'),

    getProfitLoss: () => this.request<any>('/api/reports/profit-loss'),

    getTax: () => this.request<any>('/api/reports/tax'),

    exportPdf: (reportData: { reportType: string; title: string; filters?: any }) =>
      this.request<{ downloadUrl?: string; pdfBase64?: string; success: boolean }>(
        '/api/reports/export',
        {
          method: 'POST',
          body: JSON.stringify(reportData),
        }
      ),
  };

  // ================= 11. BUSINESS & SETTINGS API =================
  public business = {
    getInfo: () => this.request<BusinessProfile>('/api/business'),

    updateInfo: (id: string | number, updates: any) =>
      this.request<BusinessProfile>(`/api/business/${id}`, {
        method: 'PUT',
        body: JSON.stringify(updates),
      }),

    getBranches: () => this.request<Branch[]>('/api/branch'),

    createBranch: (data: { name: string; code?: string; city?: string; state?: string; phone?: string; address?: string; isMainBranch?: boolean }) =>
      this.request<Branch>('/api/branch', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    getSettings: () => this.request<any>('/api/business-settings'),

    updateSettings: (settings: any) =>
      this.request<any>('/api/business-settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      }),

    getInvoiceSettings: () => this.request<any>('/api/invoice-settings'),

    updateInvoiceSettings: (settings: any) =>
      this.request<any>('/api/invoice-settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      }),
  };

  // ================= 12. DASHBOARD API =================
  public dashboard = {
    getSummary: () => this.request<any>('/api/dashboard/summary'),
    getChart: () => this.request<any>('/api/dashboard/chart'),
    getSales: () => this.request<any>('/api/dashboard/sales'),
  };

  // ================= 13. USERS & ROLES API =================

  // ================= STAFF / ROLES MANAGEMENT API =================
  public staff = {
    getRoles: () => this.request<any[]>('/api/roles'),

    createRole: (data: { name: string; description: string }) =>
      this.request<any>('/api/roles', { method: 'POST', body: JSON.stringify(data) }),

    updateRole: (id: string, data: any) =>
      this.request<any>(`/api/roles/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

    deleteRole: (id: string) =>
      this.request<any>(`/api/roles/${id}`, { method: 'DELETE' }),

    getRolePermissions: (roleId: string) =>
      this.request<any[]>(`/api/roles/${roleId}/permissions`),

    setRolePermissions: (roleId: string, permissions: string[]) =>
      this.request<any>(`/api/roles/${roleId}/permissions`, {
        method: 'PUT',
        body: JSON.stringify({ permissions }),
      }),
  };

  public users = {
    list: () => this.request<UserStaff[]>('/api/user'),

    getById: (id: string | number) => this.request<UserStaff>(`/api/user/${id}`),

    create: (data: Partial<UserStaff>) =>
      this.request<UserStaff>('/api/user', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    update: (id: string | number, data: Partial<UserStaff>) =>
      this.request<UserStaff>(`/api/user/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),

    delete: (id: string | number) =>
      this.request<boolean>(`/api/user/${id}`, { method: 'DELETE' }),

    getRoles: () => this.request<Role[]>('/api/roles'),
  };

  // ================= 14. INVENTORY API =================
  public inventory = {
    getAll: () => this.request<any[]>('/api/inventory'),
    getStock: () => this.request<any>('/api/inventory/stock'),
    getLowStock: () => this.request<any[]>('/api/inventory/low-stock'),
    getStockHistory: (productId: string | number) =>
      this.request<any[]>(`/api/inventory/stock-history/${productId}`),
    adjustStock: (productId: string | number, data: { quantity: number; reason: string }) =>
      this.request<any>(`/api/inventory/${productId}/adjust`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    getWarehouses: () => this.request<Warehouse[]>('/api/warehouses'),
  };

  // ================= 15. EXPENSES API =================
  public expenses = {
    list: () => this.requestAll<Expense>('/api/expenses'),

    getById: (id: string | number) => this.request<Expense>(`/api/expenses/${id}`),

    create: (expense: Partial<Expense>) =>
      this.request<Expense>('/api/expenses', {
        method: 'POST',
        body: JSON.stringify(expense),
      }),

    update: (id: string | number, expense: Partial<Expense>) =>
      this.request<Expense>(`/api/expenses/${id}`, {
        method: 'PUT',
        body: JSON.stringify(expense),
      }),

    delete: (id: string | number) =>
      this.request<boolean>(`/api/expenses/${id}`, { method: 'DELETE' }),

    getCategories: () => this.request<ExpenseCategory[]>('/api/expense-categories'),
  };

  // ================= 16. NOTIFICATIONS API =================
  public notifications = {
    list: () => this.request<NotificationItem[]>('/api/notifications'),

    markRead: (id: string | number) =>
      this.request<boolean>(`/api/notifications/${id}/read`, { method: 'PATCH' }),

    markAllRead: () =>
      this.request<boolean>('/api/notifications/read-all', { method: 'PATCH' }),
  };
  // ================= 17. PRINTER REGISTRY API =================
  public printers = {
    /** List all registered printers; optionally filter by branchId, counterId, printerType, activeOnly */
    getAll: (params?: { branchId?: number; counterId?: number; printerType?: string; activeOnly?: boolean }) => {
      const q = params ? '?' + new URLSearchParams(Object.entries(params ?? {}).filter(([,v]) => v != null).map(([k,v]) => [k, String(v)])).toString() : '';
      return this.request<any[]>(`/api/printer${q}`);
    },

    getById: (id: number) =>
      this.request<any>(`/api/printer/${id}`),

    create: (data: any) =>
      this.request<any>('/api/printer', { method: 'POST', body: JSON.stringify(data) }),

    update: (id: number, data: any) =>
      this.request<any>(`/api/printer/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

    patch: (id: number, data: any) =>
      this.request<any>(`/api/printer/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),

    delete: (id: number) =>
      this.request<any>(`/api/printer/${id}`, { method: 'DELETE' }),

    /** Set a printer as the default for its type and scope */
    setDefault: (id: number) =>
      this.request<any>(`/api/printer/${id}/set-default`, { method: 'POST' }),

    /** Test TCP connectivity for a registered printer */
    test: (id: number) =>
      this.request<any>(`/api/printer/${id}/test`, { method: 'POST' }),

    /** Test a printer address without saving (pre-registration check) */
    testAddress: (connectionType: string, address?: string, port?: number) =>
      this.request<any>('/api/printer/test-address', {
        method: 'POST',
        body: JSON.stringify({ connectionType, address, port }),
      }),

    /** Queue a print job for an invoice/bill */
    printBill: (invoiceId: number, data?: any) =>
      this.request<any>(`/api/printer/bill/${invoiceId}`, { method: 'POST', body: JSON.stringify(data ?? {}) }),

    /** Create a reprint of a previously printed job */
    reprint: (printJobId: number) =>
      this.request<any>(`/api/printer/reprint/${printJobId}`, { method: 'POST' }),

    /** Lookup: all printer types with metadata */
    getTypes: () => this.request<any[]>('/api/printer/types'),

    /** Lookup: all connection types */
    getConnectionTypes: () => this.request<any[]>('/api/printer/connection-types'),

    /** Lookup: all supported paper sizes */
    getPaperSizes: () => this.request<any[]>('/api/printer/paper-sizes'),
  };

  // ================= 18. PRINT SETTINGS API =================
  public printSettings = {
    /** Get effective print settings (counter→branch→tenant fallback) */
    get: (branchId?: number, counterId?: number) => {
      const q = new URLSearchParams();
      if (branchId)  q.set('branchId',  String(branchId));
      if (counterId) q.set('counterId', String(counterId));
      return this.request<any>(`/api/print-settings${q.toString() ? '?' + q : ''}`);
    },

    /** Full replace (PUT) */
    update: (data: any, branchId?: number, counterId?: number) => {
      const q = new URLSearchParams();
      if (branchId)  q.set('branchId',  String(branchId));
      if (counterId) q.set('counterId', String(counterId));
      return this.request<any>(`/api/print-settings${q.toString() ? '?' + q : ''}`, {
        method: 'PUT', body: JSON.stringify(data),
      });
    },

    /** Partial update (PATCH) */
    patch: (data: any, branchId?: number, counterId?: number) => {
      const q = new URLSearchParams();
      if (branchId)  q.set('branchId',  String(branchId));
      if (counterId) q.set('counterId', String(counterId));
      return this.request<any>(`/api/print-settings${q.toString() ? '?' + q : ''}`, {
        method: 'PATCH', body: JSON.stringify(data),
      });
    },

    /** Reset to system defaults */
    reset: (branchId?: number, counterId?: number) => {
      const q = new URLSearchParams();
      if (branchId)  q.set('branchId',  String(branchId));
      if (counterId) q.set('counterId', String(counterId));
      return this.request<any>(`/api/print-settings/reset${q.toString() ? '?' + q : ''}`, { method: 'POST' });
    },

    /** Get all scoped settings (tenant + all branches + all counters) */
    getAllScopes: () => this.request<any[]>('/api/print-settings/all-scopes'),

    /** Section-specific reads */
    getSection: (section: 'invoice' | 'thermal' | 'label' | 'report' | 'printer', branchId?: number, counterId?: number) => {
      const q = new URLSearchParams();
      if (branchId)  q.set('branchId',  String(branchId));
      if (counterId) q.set('counterId', String(counterId));
      return this.request<any>(`/api/print-settings/section/${section}${q.toString() ? '?' + q : ''}`);
    },

    /** HTML preview of a sample document */
    preview: (documentType: 'invoice' | 'quotation' | 'receipt' | 'report', branchId?: number, counterId?: number) => {
      const q = new URLSearchParams();
      if (branchId)  q.set('branchId',  String(branchId));
      if (counterId) q.set('counterId', String(counterId));
      return this.request<string>(`/api/print-settings/preview/${documentType}${q.toString() ? '?' + q : ''}`);
    },

    /** Lookup: paper sizes */
    getPaperSizes: () => this.request<any[]>('/api/print-settings/paper-sizes'),

    /** Lookup: printer types */
    getPrinterTypes: () => this.request<any[]>('/api/print-settings/printer-types'),

    /** Lookup: connection types */
    getConnectionTypes: () => this.request<any[]>('/api/print-settings/connection-types'),

    /** Test printer connectivity */
    test: (data: { printerTarget: string; connectionType: string; ipAddress?: string; port?: number }) =>
      this.request<any>('/api/print-settings/test', { method: 'POST', body: JSON.stringify(data) }),

    // Print jobs
    jobs: {
      queue: (data: any) =>
        this.request<any>('/api/print-settings/jobs', { method: 'POST', body: JSON.stringify(data) }),

      list: (params?: { status?: string; documentType?: string; page?: number; pageSize?: number }) => {
        const q = params ? '?' + new URLSearchParams(Object.entries(params ?? {}).filter(([,v]) => v != null).map(([k,v]) => [k, String(v)])).toString() : '';
        return this.request<any[]>(`/api/print-settings/jobs${q}`);
      },

      getById: (jobId: number) => this.request<any>(`/api/print-settings/jobs/${jobId}`),

      updateStatus: (jobId: number, status: string, errorMessage?: string) => {
        const q = `?status=${encodeURIComponent(status)}${errorMessage ? `&errorMessage=${encodeURIComponent(errorMessage)}` : ''}`;
        return this.request<any>(`/api/print-settings/jobs/${jobId}/status${q}`, { method: 'PATCH' });
      },

      retry: (jobId: number) =>
        this.request<any>(`/api/print-settings/jobs/${jobId}/retry`, { method: 'POST' }),

      reprint: (jobId: number) =>
        this.request<any>(`/api/print-settings/jobs/${jobId}/reprint`, { method: 'POST' }),

      cancel: (jobId: number) =>
        this.request<any>(`/api/print-settings/jobs/${jobId}`, { method: 'DELETE' }),
    },
  };

  // ================= 19. PAYMENT API =================
  public payments = {
    /** Create a full payment (supports split methods) */
    create: (data: any) =>
      this.request<any>('/api/payments/create', { method: 'POST', body: JSON.stringify(data) }),

    /** List all payments with pagination */
    list: (page = 1, pageSize = 20) =>
      this.request<any>(`/api/payments?page=${page}&pageSize=${pageSize}`),

    /** Get single payment by id */
    getById: (id: number) =>
      this.request<any>(`/api/payments/${id}`),

    /** Get daily payment summary */
    dailySummary: (date?: string, branchId?: number) => {
      const q = new URLSearchParams();
      if (date) q.set('date', date);
      if (branchId) q.set('branchId', String(branchId));
      return this.request<any>(`/api/payments/daily-summary${q.toString() ? '?' + q : ''}`);
    },

    /** Get due / outstanding payments */
    due: () => this.request<any>('/api/payments/due'),

    /** Collect a due amount */
    collectDue: (data: any) =>
      this.request<any>('/api/payments/collect-due', { method: 'POST', body: JSON.stringify(data) }),
  };

  public paymentTerminals = {
    list: () => this.request<any>('/api/payment-terminals'),

    register: (data: any) =>
      this.request<any>('/api/payment-terminals/register', { method: 'POST', body: JSON.stringify(data) }),

    update: (id: number, data: any) =>
      this.request<any>(`/api/payment-terminals/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

    testConnection: (id: number) =>
      this.request<any>(`/api/payment-terminals/${id}/test-connection`, { method: 'POST' }),

    delete: (id: number) =>
      this.request<any>(`/api/payment-terminals/${id}`, { method: 'DELETE' }),
  };

  public paymentTransactions = {
    initiate: (data: any) =>
      this.request<any>('/api/payment-transactions/initiate', { method: 'POST', body: JSON.stringify(data) }),

    getStatus: (id: number) =>
      this.request<any>(`/api/payment-transactions/status/${id}`),

    cancel: (id: number) =>
      this.request<any>(`/api/payment-transactions/${id}/cancel`, { method: 'POST' }),
  };

  public paymentRefunds = {
    create: (data: any) =>
      this.request<any>('/api/payment-refunds/create', { method: 'POST', body: JSON.stringify(data) }),

    list: (paymentId?: number) => {
      const q = paymentId ? `?paymentId=${paymentId}` : '';
      return this.request<any>(`/api/payment-refunds${q}`);
    },
  };

  public paymentConfig = {
    get: (branchId?: number) => {
      const q = branchId ? `?branchId=${branchId}` : '';
      return this.request<any>(`/api/payment-config${q}`);
    },

    update: (methods: any[], branchId?: number) => {
      const q = branchId ? `?branchId=${branchId}` : '';
      return this.request<any>(`/api/payment-config${q}`, { method: 'PUT', body: JSON.stringify({ methods }) });
    },
  };

  public paymentProviders = {
    list: () => this.request<any>('/api/payment-providers'),
  };

  // ─── Convenience HTTP wrappers (used by Wave 3 & feature pages) ───────────
  public async get<T = any>(endpoint: string, config?: { responseType?: 'blob' | 'json' }): Promise<{ data: any }> {
    const normalized = endpoint.startsWith('/api') ? endpoint : `/api${endpoint.startsWith('/') ? endpoint : '/' + endpoint}`;
    if (config?.responseType === 'blob') {
      const blob = await this.getBlob(normalized);
      return { data: blob };
    }
    const result = await this.request<T>(normalized, { method: 'GET' });
    return { data: { data: result } };
  }

  public async post<T = any>(endpoint: string, body?: any): Promise<{ data: any }> {
    const normalized = endpoint.startsWith('/api') ? endpoint : `/api${endpoint.startsWith('/') ? endpoint : '/' + endpoint}`;
    const result = await this.request<T>(normalized, {
      method: 'POST',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { data: { data: result } };
  }

  public async put<T = any>(endpoint: string, body?: any): Promise<{ data: any }> {
    const normalized = endpoint.startsWith('/api') ? endpoint : `/api${endpoint.startsWith('/') ? endpoint : '/' + endpoint}`;
    const result = await this.request<T>(normalized, {
      method: 'PUT',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { data: { data: result } };
  }

  public async del<T = any>(endpoint: string): Promise<{ data: any }> {
    const normalized = endpoint.startsWith('/api') ? endpoint : `/api${endpoint.startsWith('/') ? endpoint : '/' + endpoint}`;
    const result = await this.request<T>(normalized, { method: 'DELETE' });
    return { data: { data: result } };
  }

  // ================= 20. ZOHO POS FEATURE APIS =================
  public heldBills = {
    list: () => this.request<any[]>('/api/held-bills'),
    create: (data: any) => this.request<any>('/api/held-bills', { method: 'POST', body: JSON.stringify(data) }),
    delete: (id: number) => this.request<boolean>(`/api/held-bills/${id}`, { method: 'DELETE' }),
  };

  public cashRegisters = {
    current: () => this.request<any | null>('/api/cash-registers/current'),
    history: () => this.request<any[]>('/api/cash-registers/history'),
    open: (data: { registerName: string; openingBalance: number; branchId?: number }) =>
      this.request<any>('/api/cash-registers/open', { method: 'POST', body: JSON.stringify(data) }),
    close: (data: { registerId: number; closingBalance: number; notes?: string }) =>
      this.request<any>('/api/cash-registers/close', { method: 'POST', body: JSON.stringify(data) }),
    recordMovement: (data: { registerId: number; movementType: string; amount: number; reason: string }) =>
      this.request<any>('/api/cash-registers/cash-movement', { method: 'POST', body: JSON.stringify(data) }),
    zReport: (id: number) => this.request<any>(`/api/cash-registers/${id}/z-report`),
  };

  public offlineSync = {
    syncBatch: (transactions: any[]) =>
      this.request<any[]>('/api/pos/sync-offline', { method: 'POST', body: JSON.stringify({ transactions }) }),
  };

  public productBundles = {
    list: () => this.request<any[]>('/api/product-bundles'),
    create: (data: any) => this.request<any>('/api/product-bundles', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: number, data: any) => this.request<any>(`/api/product-bundles/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: number) => this.request<boolean>(`/api/product-bundles/${id}`, { method: 'DELETE' }),
  };

  public productBatches = {
    list: (productId?: number, includeEmpty = false) => {
      const q = new URLSearchParams();
      if (productId) q.set('productId', String(productId));
      if (includeEmpty) q.set('includeEmpty', 'true');
      return this.request<any[]>(`/api/product-batches${q.toString() ? '?' + q : ''}`);
    },
    getFefo: (productId: number) => this.request<any | null>(`/api/product-batches/fefo/${productId}`),
    expiring: (days = 30) => this.request<any[]>(`/api/product-batches/expiring?days=${days}`),
    lookupSerial: (serial: string) => this.request<any>(`/api/product-batches/serial/${encodeURIComponent(serial)}`),
    create: (data: any) => this.request<any>('/api/product-batches', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: number, data: any) => this.request<any>(`/api/product-batches/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: number) => this.request<boolean>(`/api/product-batches/${id}`, { method: 'DELETE' }),
  };

  public stockTransfers = {
    list: () => this.request<any[]>('/api/stock-transfers'),
    create: (data: any) => this.request<any>('/api/stock-transfers', { method: 'POST', body: JSON.stringify(data) }),
    updateStatus: (id: number, status: string) =>
      this.request<any>(`/api/stock-transfers/${id}/status`, { method: 'PUT', body: JSON.stringify(status) }),
  };

  public outlets = {
    analytics: () => this.request<any>('/api/outlets/analytics'),
  };

  public ecommerce = {
    listOrders: (status?: string) =>
      this.request<any[]>(`/api/ecommerce/orders${status ? `?status=${encodeURIComponent(status)}` : ''}`),
    createOrder: (data: any) =>
      this.request<any>('/api/ecommerce/orders', { method: 'POST', body: JSON.stringify(data) }),
    fulfillOrder: (id: number) =>
      this.request<any>(`/api/ecommerce/orders/${id}/fulfill`, { method: 'POST' }),
    cancelOrder: (id: number) =>
      this.request<any>(`/api/ecommerce/orders/${id}/cancel`, { method: 'POST' }),
  };

  public currencies = {
    list: () => this.request<any[]>('/api/currencies'),
    save: (data: any) => this.request<any>('/api/currencies', { method: 'POST', body: JSON.stringify(data) }),
    setBase: (id: number) => this.request<any>(`/api/currencies/${id}/set-base`, { method: 'POST' }),
    delete: (id: number) => this.request<boolean>(`/api/currencies/${id}`, { method: 'DELETE' }),
  };

  public devices = {
    list: () => this.request<any[]>('/api/devices'),
    create: (data: any) => this.request<any>('/api/devices', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: number, data: any) => this.request<any>(`/api/devices/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: number) => this.request<boolean>(`/api/devices/${id}`, { method: 'DELETE' }),
    getSettings: () => this.request<any>('/api/device-settings'),
    updateSettings: (data: any) => this.request<any>('/api/device-settings', { method: 'PATCH', body: JSON.stringify(data) }),
    resetSettings: () => this.request<any>('/api/device-settings/reset', { method: 'POST' }),
    scanBarcode: (data: { barcodeValue: string; module: number; branchId?: number }) =>
      this.request<any>('/api/barcode/scan', { method: 'POST', body: JSON.stringify(data) }),
    lookupBarcode: (code: string) => this.request<any>(`/api/barcode/lookup/${encodeURIComponent(code)}`),
    captureWeight: (data: { weight: number; unit: number; captureMode: number; module: number; productId?: number; ratePerUnit?: number }) =>
      this.request<any>('/api/weighing-scale/capture', { method: 'POST', body: JSON.stringify(data) }),
    openCashDrawer: (data?: { reason?: string; invoiceId?: number }) =>
      this.request<boolean>('/api/cash-drawer/open', { method: 'POST', body: JSON.stringify(data ?? { reason: 'POS Cash Sale' }) }),
    drawerStatus: () => this.request<string>('/api/cash-drawer/status'),
  };

  // ─── Utility: download a file as Blob ──────────────────────────────────────
  public async getBlob(endpoint: string): Promise<Blob> {
    const url = `${this.baseUrl}${endpoint.startsWith('/') ? endpoint : '/' + endpoint}`;
    const token = this.getToken();
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const res = await fetch(url, { headers });
    if (!res.ok) throw new Error(`Download failed: ${res.status}`);
    return res.blob();
  }

  // ─── Utility: POST multipart/form-data ────────────────────────────────────
  public async postForm<T = any>(endpoint: string, form: FormData): Promise<{ data: T }> {
    const url = `${this.baseUrl}${endpoint.startsWith('/') ? endpoint : '/' + endpoint}`;
    const token = this.getToken();
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const res = await fetch(url, { method: 'POST', headers, body: form });
    const json = await res.json();
    if (!res.ok) throw new Error(json?.message || `Upload failed: ${res.status}`);
    return { data: json?.data ?? json };
  }
}

export const api = new ApiService();
export default api;
