import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Barcode,
  Plus,
  Trash2,
  PauseCircle,
  CreditCard,
  QrCode,
  Banknote,
  Send,
  Download,
  CheckCircle2,
  Users,
  Percent,
  Smartphone,
  Mail,
  AlertTriangle,
  Scale,
  Monitor,
  Layers,
  PackageOpen,
  Coins,
  ShieldAlert,
  DollarSign,
  X,
} from 'lucide-react';
import { useStore } from '../../store/useStore';
import type { Product, PaymentMethod, Invoice, SplitPaymentDetail } from '../../types';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../components/common/Toast';
import { whatsappService } from '../../services/whatsappService';
import { emailService } from '../../services/emailService';
import { pdfService } from '../../services/pdfService';
import { SmartPrintButton } from '../../components/print/SmartPrintButton';
import { api } from '../../services/apiClient';
import { posHardwareService } from '../../services/posHardwareService';

interface BundleSummary {
  id: number;
  name: string;
  sku?: string;
  barcode?: string;
  bundlePrice: number;
  regularTotal: number;
  savings: number;
  availableBundleStock: number;
  items: { productId: number; productName: string; quantity: number; unitPrice: number }[];
}

interface BatchItem {
  id: number;
  productId: number;
  batchCode: string;
  serialNumber?: string;
  expiryDate?: string;
  quantity: number;
  sellingPrice?: number;
  daysToExpiry?: number;
}

export const BillingPage: React.FC = () => {
  const { showToast } = useToast();
  const navigate = useNavigate();

  const {
    products,
    categories,
    customers,
    selectedCustomer,
    setSelectedCustomer,
    cart,
    addToCart,
    removeFromCart,
    updateCartQuantity,
    updateCartDiscount,
    clearCart,
    posExtraDiscount,
    setPosExtraDiscount,
    holdCurrentBill,
    heldBills,
    resumeHeldBill,
    deleteHeldBill,
    completeSale,
    addCustomer,
    businessProfile,
    activeRegisterSession,
    setActiveRegisterSession,
    currencies,
    activeCurrency,
    setActiveCurrency,
    backendStatus,
  } = useStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [catalogMode, setCatalogMode] = useState<'products' | 'bundles'>('products');
  const [bundles, setBundles] = useState<BundleSummary[]>([]);
  const [batchesByProduct, setBatchesByProduct] = useState<Record<number, BatchItem[]>>({});

  // Modals
  const [showAddCustomerModal, setShowAddCustomerModal] = useState(false);
  const [showHeldBillsDrawer, setShowHeldBillsDrawer] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [showScaleModal, setShowScaleModal] = useState(false);
  const [showBatchPickerModal, setShowBatchPickerModal] = useState(false);
  const [showOpenRegisterModal, setShowOpenRegisterModal] = useState(false);

  // Barcode scan feedback banner
  const [scanFlash, setScanFlash] = useState<{ status: 'found' | 'not_found'; code: string; message: string } | null>(null);
  const barcodeBufferRef = useRef('');
  const lastKeyTimeRef = useRef(0);

  // Weighing scale modal state
  const [scaleProduct, setScaleProduct] = useState<Product | null>(null);
  const [scaleWeight, setScaleWeight] = useState<string>('1.000');
  const [scaleUnit, setScaleUnit] = useState<'kg' | 'g'>('kg');
  const [readingScale, setReadingScale] = useState(false);

  // Batch picker state
  const [batchProduct, setBatchProduct] = useState<Product | null>(null);
  const [batchOptions, setBatchOptions] = useState<BatchItem[]>([]);

  // Register quick-open state
  const [regName, setRegName] = useState('Main Counter POS');
  const [regOpeningCash, setRegOpeningCash] = useState('1000');

  // Payment Modal States
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<PaymentMethod>('cash');
  const [amountReceived, setAmountReceived] = useState<number>(0);
  const [upiRefId, setUpiRefId] = useState('UPI/' + Math.floor(100000000000 + Math.random() * 900000000000));
  const [splitDetails, setSplitDetails] = useState<SplitPaymentDetail>({ cash: 0, upi: 0, card: 0, credit: 0 });
  const [paymentNotes, setPaymentNotes] = useState('');
  const [isCompletingSale, setIsCompletingSale] = useState(false);

  // Generated Invoice Result State
  const [lastInvoice, setLastInvoice] = useState<Invoice | null>(null);

  // Sending status
  const [isSendingWhatsApp, setIsSendingWhatsApp] = useState(false);
  const [waPhone, setWaPhone] = useState('');
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [emailTo, setEmailTo] = useState('');

  // New Customer Form State
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustGstin, setNewCustGstin] = useState('');

  const searchInputRef = useRef<HTMLInputElement>(null);

  // Load bundles & batches when connected
  useEffect(() => {
    if (backendStatus !== 'connected' || !api.getToken()) return;
    api.productBundles.list().then((res) => setBundles(res || [])).catch(() => {});
    api.productBatches.list(undefined, false).then((list: BatchItem[]) => {
      const grouped: Record<number, BatchItem[]> = {};
      for (const b of list || []) {
        if (!grouped[b.productId]) grouped[b.productId] = [];
        grouped[b.productId].push(b);
      }
      setBatchesByProduct(grouped);
    }).catch(() => {});
  }, [backendStatus]);

  // Filter Products
  const filteredProducts = products.filter((prod) => {
    const matchesCat = selectedCategory === 'All' || prod.category === selectedCategory;
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !q ||
      prod.name.toLowerCase().includes(q) ||
      prod.sku.toLowerCase().includes(q) ||
      (prod.barcode || '').toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  const filteredBundles = bundles.filter((b) => {
    const q = searchQuery.toLowerCase().trim();
    return !q || b.name.toLowerCase().includes(q) || (b.sku || '').toLowerCase().includes(q) || (b.barcode || '').toLowerCase().includes(q);
  });

  // Calculations
  const subtotal = cart.reduce((sum, item) => sum + (item.customPrice ?? item.product.sellingPrice) * item.quantity, 0);
  const itemDiscountTotal = cart.reduce(
    (sum, item) => sum + (item.customPrice ?? item.product.sellingPrice) * item.quantity * (item.discountPercentage / 100),
    0
  );
  const taxTotal = cart.reduce((sum, item) => sum + item.taxAmount, 0);
  const rawGrandTotal = Math.max(0, subtotal - itemDiscountTotal - posExtraDiscount);
  const grandTotal = Math.round(rawGrandTotal);
  const roundOff = (grandTotal - rawGrandTotal).toFixed(2);
  const convertedTotal = grandTotal * (activeCurrency.exchangeRate || 1);

  useEffect(() => {
    setAmountReceived(grandTotal);
  }, [grandTotal]);

  // Live broadcast to Customer Pole Display whenever cart changes
  useEffect(() => {
    posHardwareService.updatePoleDisplay({
      storeName: businessProfile.storeName || businessProfile.name,
      customerName: selectedCustomer?.name || 'Walk-in Customer',
      items: cart.map((c) => ({
        name: c.product.name,
        qty: c.quantity,
        price: c.customPrice ?? c.product.sellingPrice,
        total: c.lineTotal,
      })),
      subtotal,
      discount: itemDiscountTotal + posExtraDiscount,
      tax: taxTotal,
      grandTotal,
      currencySymbol: activeCurrency.symbol || '₹',
      lastScannedItem: cart.length > 0 ? cart[cart.length - 1].product.name : undefined,
      status: cart.length > 0 ? 'billing' : 'idle',
      updatedAt: new Date().toISOString(),
    });
  }, [cart, selectedCustomer, subtotal, itemDiscountTotal, posExtraDiscount, taxTotal, grandTotal, activeCurrency, businessProfile]);

  const handleSelectProduct = useCallback(
    (prod: Product) => {
      if (prod.stock <= 0) {
        showToast(`${prod.name} is out of stock`, 'warning');
        return;
      }
      // If sold by kg/weight, offer weighing scale modal
      if (prod.unit === 'kg') {
        setScaleProduct(prod);
        setScaleWeight('1.000');
        setScaleUnit('kg');
        setShowScaleModal(true);
        return;
      }
      // Check if product has batches tracked
      const prodIdNum = Number(prod.id);
      const prodBatches = batchesByProduct[prodIdNum];
      if (prodBatches && prodBatches.length > 0) {
        setBatchProduct(prod);
        setBatchOptions(prodBatches);
        setShowBatchPickerModal(true);
        return;
      }
      addToCart(prod);
    },
    [addToCart, batchesByProduct, showToast]
  );

  const handleAddBundleToCart = (bundle: BundleSummary) => {
    if (bundle.availableBundleStock <= 0) {
      showToast(`Insufficient stock for bundle "${bundle.name}"`, 'warning');
      return;
    }
    const factor = bundle.regularTotal > 0 ? bundle.bundlePrice / bundle.regularTotal : 1;
    let addedCount = 0;
    for (const bi of bundle.items) {
      const prod = products.find((p) => Number(p.id) === bi.productId);
      if (prod) {
        addToCart(prod, bi.quantity, Number((prod.sellingPrice * factor).toFixed(2)));
        addedCount++;
      }
    }
    if (addedCount > 0) {
      showToast(`Added bundle "${bundle.name}" (${addedCount} items)`, 'success');
    } else {
      showToast('Bundle component products not found in catalog', 'warning');
    }
  };

  // Barcode scan handler (matches local catalog, bundles, or backend lookup)
  const processBarcodeScan = useCallback(
    async (rawCode: string) => {
      const code = rawCode.trim();
      if (!code) return;

      // 1. Check local product barcode/SKU
      const localMatch = products.find(
        (p) => (p.barcode && p.barcode.toLowerCase() === code.toLowerCase()) || p.sku.toLowerCase() === code.toLowerCase()
      );
      if (localMatch) {
        handleSelectProduct(localMatch);
        setScanFlash({ status: 'found', code, message: `Added ${localMatch.name}` });
        setTimeout(() => setScanFlash(null), 2500);
        if (backendStatus === 'connected' && api.getToken()) {
          void api.devices.scanBarcode({ barcodeValue: code, module: 1 }).catch(() => {});
        }
        return;
      }

      // 2. Check bundles
      const bundleMatch = bundles.find(
        (b) => (b.barcode && b.barcode.toLowerCase() === code.toLowerCase()) || (b.sku && b.sku.toLowerCase() === code.toLowerCase())
      );
      if (bundleMatch) {
        handleAddBundleToCart(bundleMatch);
        setScanFlash({ status: 'found', code, message: `Added bundle ${bundleMatch.name}` });
        setTimeout(() => setScanFlash(null), 2500);
        return;
      }

      // 3. Fallback to backend barcode & serial lookup
      if (backendStatus === 'connected' && api.getToken()) {
        try {
          const res = await api.devices.scanBarcode({ barcodeValue: code, module: 1 });
          if (res?.isFound && res?.product) {
            const matched = products.find((p) => Number(p.id) === res.product.id);
            if (matched) {
              handleSelectProduct(matched);
              setScanFlash({ status: 'found', code, message: `Scanned ${matched.name}` });
              setTimeout(() => setScanFlash(null), 2500);
              return;
            }
          }
        } catch {
          // try serial lookup
        }
        try {
          const serialBatch = await api.productBatches.lookupSerial(code);
          if (serialBatch?.productId) {
            const matched = products.find((p) => Number(p.id) === serialBatch.productId);
            if (matched) {
              addToCart(matched, 1, serialBatch.sellingPrice ?? matched.sellingPrice);
              setScanFlash({ status: 'found', code, message: `Serial ${code} -> ${matched.name}` });
              setTimeout(() => setScanFlash(null), 2500);
              return;
            }
          }
        } catch {
          // not found
        }
      }

      setScanFlash({ status: 'not_found', code, message: `No product found for barcode "${code}"` });
      showToast(`Barcode "${code}" not found`, 'error');
      setTimeout(() => setScanFlash(null), 4000);
    },
    [products, bundles, backendStatus, handleSelectProduct, addToCart, showToast]
  );

  // Global HID Barcode Scanner & POS Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // POS Function Keys
      if (e.key === 'F4') {
        e.preventDefault();
        setShowAddCustomerModal(true);
        return;
      }
      if (e.key === 'F6' && cart.length > 0) {
        e.preventDefault();
        setShowPaymentModal(true);
        return;
      }
      if (e.key === 'F8' && cart.length > 0) {
        e.preventDefault();
        handleHoldBill();
        return;
      }
      if (e.key === 'Escape') {
        setShowPaymentModal(false);
        setShowHeldBillsDrawer(false);
        setShowScaleModal(false);
        setShowBatchPickerModal(false);
        return;
      }

      // Skip barcode HID capture if user is typing in a modal or non-search input
      const activeTag = (document.activeElement?.tagName || '').toLowerCase();
      const isSearchFocused = document.activeElement === searchInputRef.current;
      if ((activeTag === 'input' || activeTag === 'textarea' || activeTag === 'select') && !isSearchFocused) {
        return;
      }

      const now = Date.now();
      if (e.key === 'Enter') {
        if (isSearchFocused && searchQuery.trim().length >= 3) {
          // Allow pressing Enter in search box to scan/add exact barcode match
          const exact = products.find(
            (p) => (p.barcode && p.barcode.toLowerCase() === searchQuery.trim().toLowerCase()) || p.sku.toLowerCase() === searchQuery.trim().toLowerCase()
          );
          if (exact || /^\d{6,}$/.test(searchQuery.trim())) {
            e.preventDefault();
            void processBarcodeScan(searchQuery.trim());
            setSearchQuery('');
            barcodeBufferRef.current = '';
            return;
          }
        }
        if (barcodeBufferRef.current.length >= 4 && now - lastKeyTimeRef.current < 80) {
          e.preventDefault();
          const code = barcodeBufferRef.current;
          barcodeBufferRef.current = '';
          void processBarcodeScan(code);
          return;
        }
        barcodeBufferRef.current = '';
        return;
      }

      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (now - lastKeyTimeRef.current > 65) {
          barcodeBufferRef.current = '';
        }
        barcodeBufferRef.current += e.key;
        lastKeyTimeRef.current = now;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cart.length, searchQuery, products, processBarcodeScan]);

  const handleHoldBill = () => {
    const held = holdCurrentBill('Hold from cashier POS');
    if (held) {
      showToast(`Bill held as ${held.billNumber}`, 'info', 'Bill Saved');
    }
  };

  const handleOpenRegisterQuick = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const opened = await api.cashRegisters.open({
        registerName: regName || 'Main Counter POS',
        openingBalance: Number(regOpeningCash) || 0,
      });
      setActiveRegisterSession(opened);
      setShowOpenRegisterModal(false);
      showToast(`Register "${opened.registerName}" opened with ₹${opened.openingBalance}`, 'success');
    } catch (err: any) {
      showToast(err.message || 'Could not open register', 'error');
    }
  };

  const handleReadSerialScale = async () => {
    setReadingScale(true);
    try {
      const kg = await posHardwareService.connectWeighingScale();
      setScaleWeight(kg.toFixed(3));
      setScaleUnit('kg');
      showToast(`Weight captured: ${kg.toFixed(3)} kg`, 'success');
    } catch (err: any) {
      showToast(err.message || 'Could not read from weighing scale', 'warning');
    } finally {
      setReadingScale(false);
    }
  };

  const handleConfirmScaleWeight = async () => {
    if (!scaleProduct) return;
    const raw = parseFloat(scaleWeight) || 0;
    if (raw <= 0) {
      showToast('Enter a valid positive weight', 'warning');
      return;
    }
    const qtyInKg = scaleUnit === 'g' ? raw / 1000 : raw;
    addToCart(scaleProduct, qtyInKg);
    if (backendStatus === 'connected' && api.getToken()) {
      void api.devices
        .captureWeight({
          weight: qtyInKg,
          unit: 1,
          captureMode: 4,
          module: 1,
          productId: /^\d+$/.test(scaleProduct.id) ? Number(scaleProduct.id) : undefined,
          ratePerUnit: scaleProduct.sellingPrice,
        })
        .catch(() => {});
    }
    setShowScaleModal(false);
    showToast(`Added ${qtyInKg.toFixed(3)} kg of ${scaleProduct.name}`, 'success');
  };

  const handleExecutePayment = async () => {
    if (selectedPaymentMethod === 'split') {
      const splitSum = (splitDetails.cash || 0) + (splitDetails.upi || 0) + (splitDetails.card || 0) + (splitDetails.credit || 0);
      if (splitSum < grandTotal) {
        showToast(`Split amounts (₹${splitSum}) must cover bill total (₹${grandTotal})`, 'warning');
        return;
      }
    }
    setIsCompletingSale(true);
    try {
      const invoice = await completeSale({
        paymentMethod: selectedPaymentMethod,
        splitDetails: selectedPaymentMethod === 'split' ? splitDetails : undefined,
        amountReceived,
        notes: selectedPaymentMethod === 'upi' ? `${paymentNotes} [UPI Ref: ${upiRefId}]`.trim() : paymentNotes,
      });

      // Trigger Cash Drawer if cash was tendered
      if (selectedPaymentMethod === 'cash' || (selectedPaymentMethod === 'split' && (splitDetails.cash || 0) > 0)) {
        void posHardwareService.openCashDrawer('Cash Sale', /^\d+$/.test(invoice.id) ? Number(invoice.id) : undefined);
      }

      // Broadcast Paid state + Change Due to Pole Display
      posHardwareService.updatePoleDisplay({
        storeName: businessProfile.storeName || businessProfile.name,
        customerName: invoice.customerName,
        items: invoice.items.map((it) => ({ name: it.productName, qty: it.quantity, price: it.price, total: it.total })),
        subtotal: invoice.subtotal,
        discount: invoice.itemDiscountTotal + invoice.extraDiscount,
        tax: invoice.taxTotal,
        grandTotal: invoice.grandTotal,
        currencySymbol: activeCurrency.symbol || '₹',
        status: 'paid',
        amountReceived,
        changeDue: Math.max(0, amountReceived - invoice.grandTotal),
        updatedAt: new Date().toISOString(),
      });

      setLastInvoice(invoice);
      setShowPaymentModal(false);
      setShowSuccessModal(true);
      showToast(`Invoice ${invoice.invoiceNumber} generated!`, 'success', 'Sale Completed');
    } catch (err: any) {
      showToast(err.message || 'Payment failed', 'error');
    } finally {
      setIsCompletingSale(false);
    }
  };

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustName || !newCustPhone) return;
    try {
      const created = await addCustomer({
        name: newCustName,
        phone: newCustPhone,
        gstin: newCustGstin || undefined,
        type: 'retail',
      });
      setSelectedCustomer(created);
      setShowAddCustomerModal(false);
      setNewCustName('');
      setNewCustPhone('');
      setNewCustGstin('');
      showToast(`Customer ${created.name} added`, 'success');
    } catch (err: any) {
      showToast(err.message || 'Could not add customer', 'error');
    }
  };

  const handleSendWhatsApp = async () => {
    if (!lastInvoice) return;
    setIsSendingWhatsApp(true);
    try {
      await whatsappService.sendInvoice({
        customerName: lastInvoice.customerName,
        phone: waPhone || lastInvoice.customerPhone,
        invoiceNumber: lastInvoice.invoiceNumber,
        grandTotal: lastInvoice.grandTotal,
      });
      setIsSendingWhatsApp(false);
      showToast(`Invoice sent via WhatsApp to ${waPhone || lastInvoice.customerPhone}`, 'success');
    } catch (err: any) {
      setIsSendingWhatsApp(false);
      showToast(err.message || 'WhatsApp sending failed', 'error');
    }
  };

  const handleSendEmail = async () => {
    if (!lastInvoice) return;
    setIsSendingEmail(true);
    try {
      await emailService.sendInvoiceEmail({
        toEmail: emailTo,
        customerName: lastInvoice.customerName,
        invoiceNumber: lastInvoice.invoiceNumber,
        grandTotal: lastInvoice.grandTotal,
      });
      setIsSendingEmail(false);
      setShowEmailModal(false);
      showToast(`Invoice emailed to ${emailTo}`, 'success');
    } catch (err: any) {
      setIsSendingEmail(false);
      showToast(err.message || 'Email failed', 'error');
    }
  };

  return (
    <div className="h-[calc(100vh-5rem)] flex flex-col gap-3 -m-4 sm:-m-6 lg:-m-8 p-4 sm:p-5 bg-slate-100/70 overflow-hidden">
      {/* Top POS Header Bar */}
      <div className="bg-white p-3 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        {/* Customer Selector */}
        <div className="flex items-center gap-2 flex-1 min-w-[240px]">
          <Users className="w-4 h-4 text-indigo-600 shrink-0" />
          <div className="flex-1 min-w-0">
            <select
              value={selectedCustomer.id}
              onChange={(e) => {
                const found = customers.find((c) => c.id === e.target.value);
                if (found) setSelectedCustomer(found);
              }}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600/30"
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.phone !== 'N/A' ? `(${c.phone})` : ''}{' '}
                  {c.outstandingBalance > 0 ? `• Khata Due ₹${c.outstandingBalance}` : ''}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={() => setShowAddCustomerModal(true)}
            className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium flex items-center gap-1 shrink-0"
            title="Add New Customer (F4)"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Add</span>
          </button>

          {selectedCustomer.outstandingBalance > 0 && (
            <Badge variant="warning" size="sm" className="hidden md:inline-flex shrink-0">
              Khata: ₹{selectedCustomer.outstandingBalance.toLocaleString()}
            </Badge>
          )}
        </div>

        {/* Zoho POS Hardware & Session Toolbar */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Register Session Status */}
          {backendStatus === 'connected' && (
            <button
              onClick={() => (activeRegisterSession ? navigate('/register') : setShowOpenRegisterModal(true))}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                activeRegisterSession
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                  : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
              }`}
            >
              {activeRegisterSession ? <CheckCircle2 className="w-3.5 h-3.5" /> : <ShieldAlert className="w-3.5 h-3.5" />}
              <span className="hidden xl:inline">
                {activeRegisterSession ? `${activeRegisterSession.registerName}` : 'Open Register'}
              </span>
            </button>
          )}

          {/* Customer Pole Display Launcher */}
          <button
            onClick={() => window.open('/pole-display', 'MasterBillingPoleDisplay', 'width=1024,height=720')}
            className="flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors"
            title="Launch Customer-Facing Pole Display"
          >
            <Monitor className="w-3.5 h-3.5 text-indigo-600" />
            <span className="hidden xl:inline">Pole Display</span>
          </button>

          {/* Cash Drawer Trigger */}
          <button
            onClick={() => {
              void posHardwareService.openCashDrawer('Manual Drawer Open');
              showToast('Cash drawer open pulse sent', 'info');
            }}
            className="flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors"
            title="Open Cash Drawer"
          >
            <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
            <span className="hidden xl:inline">Drawer</span>
          </button>

          {/* Weighing Scale Quick Capture */}
          <button
            onClick={() => {
              const weightProd = products.find((p) => p.unit === 'kg') || products[0] || null;
              setScaleProduct(weightProd);
              setScaleWeight('1.000');
              setShowScaleModal(true);
            }}
            className="flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors"
            title="Weighing Scale Input"
          >
            <Scale className="w-3.5 h-3.5 text-amber-600" />
            <span className="hidden lg:inline">Scale</span>
          </button>

          {/* Held Bills Tray Button */}
          <button
            onClick={() => setShowHeldBillsDrawer(true)}
            className="relative flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 rounded-lg text-xs font-semibold transition-colors"
          >
            <PauseCircle className="w-4 h-4" />
            <span>Held Bills</span>
            {heldBills.length > 0 && (
              <span className="w-5 h-5 rounded-full bg-amber-600 text-white text-[10px] font-bold flex items-center justify-center">
                {heldBills.length}
              </span>
            )}
          </button>

          {cart.length > 0 && (
            <button
              onClick={clearCart}
              className="px-2.5 py-1.5 text-xs text-rose-600 hover:bg-rose-50 rounded-lg font-medium transition-colors"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Register Warning Banner if connected and no open register */}
      {backendStatus === 'connected' && !activeRegisterSession && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2 flex items-center justify-between text-xs text-amber-800 shrink-0">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
            <span>No cash register shift is open. Open a register to track shift cash & Z-Report totals.</span>
          </div>
          <button
            onClick={() => setShowOpenRegisterModal(true)}
            className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-bold text-[11px]"
          >
            Open Register Now
          </button>
        </div>
      )}

      {/* Barcode Scan Flash Indicator */}
      {scanFlash && (
        <div
          className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center justify-between border shrink-0 transition-all ${
            scanFlash.status === 'found'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
              : 'bg-rose-50 border-rose-300 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            <Barcode className="w-4 h-4" />
            <span>{scanFlash.message}</span>
          </div>
          {scanFlash.status === 'not_found' && (
            <button
              onClick={() => navigate('/products/new')}
              className="underline text-rose-700 hover:text-rose-900"
            >
              + Add Product
            </button>
          )}
        </div>
      )}

      {/* Main Billing Layout Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 min-h-0">
        {/* LEFT PRODUCT CATALOG SECTION (7 Cols) */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-4 flex flex-col min-h-0">
          {/* Search + Mode Toggle */}
          <div className="flex gap-2 mb-3 shrink-0">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Scan barcode or search by product name, SKU..."
                className="w-full pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-600/30"
              />
              <Barcode className="w-5 h-5 text-indigo-600 absolute right-3 top-1/2 -translate-y-1/2" />
            </div>

            <div className="flex bg-slate-100 p-1 rounded-xl shrink-0">
              <button
                onClick={() => setCatalogMode('products')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  catalogMode === 'products' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                Products
              </button>
              <button
                onClick={() => setCatalogMode('bundles')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                  catalogMode === 'bundles' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                <PackageOpen className="w-3.5 h-3.5" />
                <span>Combos ({bundles.length})</span>
              </button>
            </div>
          </div>

          {catalogMode === 'products' ? (
            <>
              {/* Category Tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-3 shrink-0 scrollbar-none">
                <button
                  onClick={() => setSelectedCategory('All')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                    selectedCategory === 'All'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  All Items ({products.length})
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat.name)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                      selectedCategory === cat.name
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>

              {/* Product Cards Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3 overflow-y-auto flex-1 pr-1">
                {filteredProducts.map((prod) => {
                  const hasBatches = (batchesByProduct[Number(prod.id)]?.length ?? 0) > 0;
                  return (
                    <button
                      key={prod.id}
                      onClick={() => handleSelectProduct(prod)}
                      className={`p-3 rounded-xl border text-left flex flex-col justify-between transition-all group relative overflow-hidden ${
                        prod.stock === 0
                          ? 'bg-slate-50/60 border-slate-200 opacity-60'
                          : 'bg-white hover:bg-indigo-50/40 border-slate-200/90 hover:border-indigo-300 shadow-2xs hover:shadow-md'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1 mb-1.5">
                          <span className="text-[10px] font-mono font-semibold text-slate-400 truncate">{prod.sku}</span>
                          <Badge variant={prod.stock > prod.minStock ? 'success' : prod.stock > 0 ? 'warning' : 'danger'} size="sm">
                            {prod.stock > 0 ? `${prod.stock} ${prod.unit}` : 'Out'}
                          </Badge>
                        </div>
                        <h4 className="text-xs font-bold text-slate-900 group-hover:text-indigo-600 line-clamp-2 leading-snug mb-1">
                          {prod.name}
                        </h4>
                        <div className="flex flex-wrap gap-1">
                          {prod.unit === 'kg' && (
                            <span className="text-[9px] font-bold bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded inline-flex items-center gap-0.5">
                              <Scale className="w-2.5 h-2.5" /> Scale
                            </span>
                          )}
                          {hasBatches && (
                            <span className="text-[9px] font-bold bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded inline-flex items-center gap-0.5">
                              <Layers className="w-2.5 h-2.5" /> Batch
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between mt-2">
                        <div>
                          <span className="text-xs font-extrabold text-slate-900">₹{prod.sellingPrice}</span>
                          {prod.mrp > prod.sellingPrice && (
                            <span className="text-[10px] text-slate-400 line-through ml-1">₹{prod.mrp}</span>
                          )}
                        </div>
                        <div className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center group-hover:scale-110 transition-transform">
                          <Plus className="w-3.5 h-3.5" />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 overflow-y-auto flex-1 pr-1">
              {filteredBundles.length === 0 ? (
                <div className="col-span-full flex flex-col items-center justify-center text-slate-400 py-12">
                  <PackageOpen className="w-10 h-10 stroke-1 mb-2" />
                  <p className="text-xs font-semibold">No combo bundles created yet</p>
                  <button
                    onClick={() => navigate('/products/bundles')}
                    className="mt-2 px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-bold"
                  >
                    Create Product Bundle
                  </button>
                </div>
              ) : (
                filteredBundles.map((b) => (
                  <button
                    key={b.id}
                    onClick={() => handleAddBundleToCart(b)}
                    className="p-4 rounded-xl border border-slate-200 hover:border-indigo-300 bg-white hover:bg-indigo-50/30 text-left flex flex-col justify-between transition-all"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-mono text-slate-400">{b.sku}</span>
                        <Badge variant={b.availableBundleStock > 0 ? 'success' : 'danger'} size="sm">
                          {b.availableBundleStock} packs
                        </Badge>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900">{b.name}</h4>
                      <p className="text-[11px] text-slate-500 mt-1">
                        {b.items.map((i) => `${i.quantity}× ${i.productName}`).join(', ')}
                      </p>
                    </div>
                    <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between">
                      <div>
                        <span className="text-sm font-black text-indigo-700">₹{b.bundlePrice}</span>
                        {b.savings > 0 && (
                          <span className="ml-2 text-[10px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">
                            Save ₹{b.savings.toFixed(0)}
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-bold text-indigo-600">+ Add Combo</span>
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        {/* RIGHT POS CART & CALCULATION SECTION (5 Cols) */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-4 flex flex-col min-h-0">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 shrink-0">
            <h3 className="text-sm font-bold text-slate-900">Current Cart ({cart.length})</h3>
            <div className="flex items-center gap-2">
              {/* Currency Selector */}
              <div className="flex items-center gap-1 bg-slate-100 px-2 py-1 rounded-lg">
                <Coins className="w-3.5 h-3.5 text-slate-500" />
                <select
                  value={activeCurrency.code}
                  onChange={(e) => {
                    const found = currencies.find((c) => c.code === e.target.value);
                    if (found) setActiveCurrency({ code: found.code, symbol: found.symbol, exchangeRate: found.exchangeRate });
                  }}
                  className="bg-transparent text-[11px] font-bold text-slate-700 focus:outline-none"
                >
                  {currencies.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} ({c.symbol})
                    </option>
                  ))}
                </select>
              </div>
              <span className="text-xs font-mono text-slate-400 truncate max-w-[120px]">{selectedCustomer.name}</span>
            </div>
          </div>

          {/* Cart Items List */}
          <div className="flex-1 overflow-y-auto py-2 space-y-2 pr-1 min-h-[160px]">
            {cart.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400">
                <Barcode className="w-12 h-12 stroke-1 text-slate-300 mb-2" />
                <p className="text-xs font-medium">Cart is empty</p>
                <p className="text-[11px] text-slate-400">Click products or scan barcode anywhere to add</p>
              </div>
            ) : (
              cart.map((item) => {
                const unitPrice = item.customPrice ?? item.product.sellingPrice;
                return (
                  <div key={item.product.id} className="p-2.5 bg-slate-50 rounded-xl border border-slate-100 flex items-center gap-2.5">
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">{item.product.name}</p>
                      <p className="text-[10px] text-slate-500 font-mono">
                        ₹{unitPrice} × {item.quantity} {item.product.unit} | GST {item.product.taxRate}%
                      </p>
                    </div>

                    {/* Discount quick edit */}
                    <input
                      type="number"
                      min="0"
                      max="100"
                      title="Item Discount %"
                      value={item.discountPercentage}
                      onChange={(e) => updateCartDiscount(item.product.id, Math.min(100, Math.max(0, Number(e.target.value))))}
                      className="w-11 px-1 py-0.5 bg-white border border-slate-200 rounded text-[10px] text-center font-mono"
                    />

                    {/* Quantity controls */}
                    <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-0.5">
                      <button
                        onClick={() => updateCartQuantity(item.product.id, Number((item.quantity - 1).toFixed(3)))}
                        className="w-5 h-5 flex items-center justify-center text-slate-600 hover:bg-slate-100 rounded text-xs font-bold"
                      >
                        -
                      </button>
                      <span className="w-8 text-center text-xs font-bold text-slate-900">{item.quantity}</span>
                      <button
                        onClick={() => updateCartQuantity(item.product.id, Number((item.quantity + 1).toFixed(3)))}
                        className="w-5 h-5 flex items-center justify-center text-slate-600 hover:bg-slate-100 rounded text-xs font-bold"
                      >
                        +
                      </button>
                    </div>

                    {/* Line Total */}
                    <div className="text-right shrink-0 min-w-[60px]">
                      <p className="text-xs font-bold text-slate-900">₹{item.lineTotal.toFixed(2)}</p>
                    </div>

                    <button
                      onClick={() => removeFromCart(item.product.id)}
                      className="text-slate-400 hover:text-rose-600 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {/* Cart Calculation Footer Summary */}
          <div className="pt-3 border-t border-slate-100 space-y-1.5 shrink-0 bg-slate-50/50 -mx-4 -mb-4 p-4 rounded-b-2xl">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Subtotal</span>
              <span className="font-mono">₹{subtotal.toFixed(2)}</span>
            </div>

            {itemDiscountTotal > 0 && (
              <div className="flex items-center justify-between text-xs text-emerald-600 font-medium">
                <span>Item Discounts</span>
                <span className="font-mono">-₹{itemDiscountTotal.toFixed(2)}</span>
              </div>
            )}

            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Extra Discount (₹)</span>
              <input
                type="number"
                min="0"
                value={posExtraDiscount}
                onChange={(e) => setPosExtraDiscount(Number(e.target.value))}
                className="w-20 px-2 py-0.5 bg-white border border-slate-200 rounded text-right text-xs font-mono font-bold"
              />
            </div>

            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>GST Tax (CGST + SGST)</span>
              <span className="font-mono text-slate-700">₹{taxTotal.toFixed(2)}</span>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Round off</span>
              <span className="font-mono">₹{roundOff}</span>
            </div>

            <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-slate-500 uppercase">Grand Total</span>
                <p className="text-2xl font-black text-indigo-900 tracking-tight">₹{grandTotal.toLocaleString()}</p>
                {activeCurrency.code !== 'INR' && (
                  <p className="text-[11px] font-mono font-bold text-emerald-700">
                    ≈ {activeCurrency.symbol}
                    {convertedTotal.toFixed(2)} ({activeCurrency.code})
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleHoldBill}
                  disabled={cart.length === 0}
                  className="px-3 py-3 bg-slate-200 hover:bg-slate-300 disabled:opacity-50 text-slate-800 rounded-xl text-xs font-bold transition-all flex items-center gap-1"
                  title="Hold Bill (F8)"
                >
                  <PauseCircle className="w-4 h-4" />
                  <span className="hidden sm:inline">Hold</span>
                </button>

                <button
                  onClick={() => {
                    if (cart.length === 0) {
                      showToast('Please add items to cart first', 'warning');
                      return;
                    }
                    setShowPaymentModal(true);
                  }}
                  disabled={cart.length === 0}
                  className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-extrabold shadow-lg shadow-indigo-600/30 transition-all flex items-center gap-2"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>PAY & BILL (F6)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* HELD BILLS SLIDE-OVER TRAY */}
      {showHeldBillsDrawer && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Held Bills Queue ({heldBills.length})</h3>
                <p className="text-[11px] text-slate-500">Recall a parked cart to resume checkout</p>
              </div>
              <button onClick={() => setShowHeldBillsDrawer(false)} className="p-1.5 hover:bg-slate-100 rounded-lg">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {heldBills.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-12">No held bills currently in queue.</p>
              ) : (
                heldBills.map((bill) => (
                  <div key={bill.id} className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-xs text-indigo-900">{bill.billNumber}</span>
                        <span className="text-xs font-semibold text-slate-700">{bill.customer.name}</span>
                      </div>
                      <span className="text-sm font-extrabold text-slate-900">₹{bill.grandTotal.toLocaleString()}</span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {bill.items.length} items • Held at {bill.heldAt} {bill.note ? `• ${bill.note}` : ''}
                    </p>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        onClick={() => {
                          resumeHeldBill(bill.id);
                          setShowHeldBillsDrawer(false);
                          showToast(`Resumed bill ${bill.billNumber}`, 'info');
                        }}
                        className="flex-1 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg"
                      >
                        Recall & Resume
                      </button>
                      <button
                        onClick={() => deleteHeldBill(bill.id)}
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg border border-rose-200"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* PAYMENT MODAL */}
      <Modal
        isOpen={showPaymentModal}
        onClose={() => setShowPaymentModal(false)}
        title={`Complete Payment - ₹${grandTotal.toLocaleString()}`}
        subtitle={`Customer: ${selectedCustomer.name}`}
        maxWidth="2xl"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">Select Payment Method</label>
            <div className="grid grid-cols-5 gap-2">
              {[
                { id: 'cash', label: 'Cash', icon: Banknote },
                { id: 'upi', label: 'UPI / QR', icon: QrCode },
                { id: 'card', label: 'Card', icon: CreditCard },
                { id: 'credit', label: 'Khata Credit', icon: Users },
                { id: 'split', label: 'Split Pay', icon: Percent },
              ].map((method) => {
                const Icon = method.icon;
                const active = selectedPaymentMethod === method.id;
                return (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => setSelectedPaymentMethod(method.id as PaymentMethod)}
                    className={`p-2.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all ${
                      active
                        ? 'border-indigo-600 bg-indigo-50/80 text-indigo-700 font-bold ring-2 ring-indigo-600/20'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span className="text-[11px]">{method.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {selectedPaymentMethod === 'cash' && (
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Amount Received (₹)</label>
                  <input
                    type="number"
                    value={amountReceived}
                    onChange={(e) => setAmountReceived(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-base font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Change to Return (₹)</label>
                  <div className="px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-lg text-base font-bold text-emerald-700 font-mono">
                    ₹{Math.max(0, amountReceived - grandTotal).toFixed(2)}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[grandTotal, 100, 200, 500, 1000, 2000].map((amt, i) => (
                  <button
                    key={`${amt}-${i}`}
                    type="button"
                    onClick={() => setAmountReceived(amt)}
                    className="px-2.5 py-1 bg-white border border-slate-200 hover:border-indigo-400 rounded-lg text-xs font-bold text-slate-700"
                  >
                    {i === 0 ? 'Exact' : `₹${amt}`}
                  </button>
                ))}
              </div>
            </div>
          )}

          {selectedPaymentMethod === 'upi' && (
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-col items-center text-center space-y-3">
              <div className="w-32 h-32 bg-white p-2 border border-slate-300 rounded-xl shadow-xs flex items-center justify-center">
                <QrCode className="w-24 h-24 text-slate-800" />
              </div>
              <p className="text-xs font-bold text-slate-900">Scan UPI QR to Pay ₹{grandTotal}</p>
              <div className="w-full text-left">
                <label className="block text-xs font-semibold text-slate-700 mb-1">UPI Reference ID</label>
                <input
                  type="text"
                  value={upiRefId}
                  onChange={(e) => setUpiRefId(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono text-slate-800"
                />
              </div>
            </div>
          )}

          {selectedPaymentMethod === 'card' && (
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2 text-center">
              <CreditCard className="w-10 h-10 text-indigo-600 mx-auto" />
              <p className="text-xs font-bold text-slate-900">Insert / Tap Card on POS Terminal</p>
              <p className="text-[11px] text-slate-500">Terminal connected</p>
            </div>
          )}

          {selectedPaymentMethod === 'credit' && (
            <div className="p-4 bg-amber-50 rounded-xl border border-amber-200 space-y-2">
              <div className="flex items-center gap-2 text-amber-800 font-semibold text-xs">
                <AlertTriangle className="w-4 h-4" />
                <span>Credit Khata Sale Confirmation</span>
              </div>
              <p className="text-xs text-amber-700">
                Bill amount <strong>₹{grandTotal}</strong> will be added to <strong>{selectedCustomer.name}</strong>'s ledger.
              </p>
            </div>
          )}

          {selectedPaymentMethod === 'split' && (
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
              <p className="text-xs font-bold text-slate-900">Split Payment (Total ₹{grandTotal}):</p>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">Cash (₹)</label>
                  <input
                    type="number"
                    value={splitDetails.cash}
                    onChange={(e) => setSplitDetails({ ...splitDetails, cash: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">UPI (₹)</label>
                  <input
                    type="number"
                    value={splitDetails.upi}
                    onChange={(e) => setSplitDetails({ ...splitDetails, upi: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">Card (₹)</label>
                  <input
                    type="number"
                    value={splitDetails.card}
                    onChange={(e) => setSplitDetails({ ...splitDetails, card: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs font-bold"
                  />
                </div>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Bill Notes (Optional)</label>
            <input
              type="text"
              value={paymentNotes}
              onChange={(e) => setPaymentNotes(e.target.value)}
              placeholder="Optional delivery or payment note..."
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
            />
          </div>

          <button
            onClick={handleExecutePayment}
            disabled={isCompletingSale}
            className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-xl font-bold text-sm shadow-md shadow-emerald-600/30 transition-all flex items-center justify-center gap-2"
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>{isCompletingSale ? 'PROCESSING...' : 'CONFIRM PAYMENT & GENERATE INVOICE'}</span>
          </button>
        </div>
      </Modal>

      {/* WEIGHING SCALE MODAL */}
      <Modal
        isOpen={showScaleModal}
        onClose={() => setShowScaleModal(false)}
        title="Weighing Scale Capture"
        subtitle={scaleProduct ? scaleProduct.name : 'Select product and capture weight'}
        maxWidth="md"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Product</label>
            <select
              value={scaleProduct?.id || ''}
              onChange={(e) => setScaleProduct(products.find((p) => p.id === e.target.value) || null)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (₹{p.sellingPrice}/{p.unit})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Weight</label>
              <input
                type="number"
                step="0.001"
                value={scaleWeight}
                onChange={(e) => setScaleWeight(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-lg font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Unit</label>
              <select
                value={scaleUnit}
                onChange={(e) => setScaleUnit(e.target.value as 'kg' | 'g')}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold"
              >
                <option value="kg">kg</option>
                <option value="g">grams</option>
              </select>
            </div>
          </div>

          {scaleProduct && (
            <div className="p-3 bg-indigo-50 rounded-xl border border-indigo-200 flex items-center justify-between">
              <span className="text-xs font-semibold text-indigo-800">Computed Price</span>
              <span className="text-base font-black text-indigo-900 font-mono">
                ₹{((parseFloat(scaleWeight) || 0) * (scaleUnit === 'g' ? 0.001 : 1) * scaleProduct.sellingPrice).toFixed(2)}
              </span>
            </div>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleReadSerialScale}
              disabled={readingScale}
              className="flex-1 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Scale className="w-4 h-4" />
              <span>{readingScale ? 'Reading Scale...' : 'Read USB Scale'}</span>
            </button>
            <button
              type="button"
              onClick={handleConfirmScaleWeight}
              className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold"
            >
              Add to Cart
            </button>
          </div>
        </div>
      </Modal>

      {/* BATCH / FEFO PICKER MODAL */}
      <Modal
        isOpen={showBatchPickerModal}
        onClose={() => setShowBatchPickerModal(false)}
        title={`Select Batch (FEFO) — ${batchProduct?.name || ''}`}
        subtitle="Sorted by earliest expiry date first"
        maxWidth="lg"
      >
        <div className="space-y-2.5">
          {batchOptions.map((b, idx) => (
            <button
              key={b.id}
              onClick={() => {
                if (batchProduct) {
                  addToCart(batchProduct, 1, b.sellingPrice ?? batchProduct.sellingPrice);
                  showToast(`Added batch ${b.batchCode}`, 'success');
                }
                setShowBatchPickerModal(false);
              }}
              className="w-full p-3 bg-slate-50 hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300 rounded-xl flex items-center justify-between text-left"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-xs text-slate-900">{b.batchCode}</span>
                  {idx === 0 && <Badge variant="success" size="sm">FEFO Recommended</Badge>}
                  {b.serialNumber && <span className="text-[10px] font-mono text-slate-500">SN: {b.serialNumber}</span>}
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Stock: {b.quantity} {b.expiryDate ? `• Exp: ${new Date(b.expiryDate).toLocaleDateString()}` : ''}
                </p>
              </div>
              <span className="text-sm font-black text-indigo-700">₹{b.sellingPrice ?? batchProduct?.sellingPrice}</span>
            </button>
          ))}
        </div>
      </Modal>

      {/* QUICK OPEN REGISTER MODAL */}
      <Modal
        isOpen={showOpenRegisterModal}
        onClose={() => setShowOpenRegisterModal(false)}
        title="Open Cash Register Session"
        subtitle="Enter opening float balance to start your shift"
        maxWidth="md"
      >
        <form onSubmit={handleOpenRegisterQuick} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Register Name</label>
            <input
              type="text"
              required
              value={regName}
              onChange={(e) => setRegName(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Opening Cash Float (₹)</label>
            <input
              type="number"
              required
              min="0"
              value={regOpeningCash}
              onChange={(e) => setRegOpeningCash(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono font-bold"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold"
          >
            Open Register & Start Billing
          </button>
        </form>
      </Modal>

      {/* POST PAYMENT SUCCESS MODAL */}
      <Modal
        isOpen={showSuccessModal}
        onClose={() => setShowSuccessModal(false)}
        title="Payment Successful!"
        subtitle={`Invoice ${lastInvoice?.invoiceNumber} generated`}
        maxWidth="lg"
      >
        <div className="space-y-4 text-center py-2">
          <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>

          <div>
            <h3 className="text-xl font-extrabold text-slate-900">₹{lastInvoice?.grandTotal.toLocaleString()} Paid</h3>
            <p className="text-xs text-slate-500 font-mono mt-0.5">
              Customer: {lastInvoice?.customerName} | Method: {lastInvoice?.paymentMethod.toUpperCase()}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100">
            <button
              onClick={() => {
                setWaPhone(lastInvoice?.customerPhone || '');
                setShowWhatsAppModal(true);
              }}
              className="p-3 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold flex flex-col items-center gap-1 transition-colors"
            >
              <Smartphone className="w-5 h-5 text-emerald-600" />
              <span>WhatsApp</span>
            </button>

            <button
              onClick={() => {
                setEmailTo(selectedCustomer.email || '');
                setShowEmailModal(true);
              }}
              className="p-3 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-semibold flex flex-col items-center gap-1 transition-colors"
            >
              <Mail className="w-5 h-5 text-sky-600" />
              <span>Email</span>
            </button>

            <button
              onClick={() => {
                if (lastInvoice) pdfService.downloadMockPDF(lastInvoice, useStore.getState().businessProfile);
              }}
              className="p-3 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-semibold flex flex-col items-center gap-1 transition-colors"
            >
              <Download className="w-5 h-5 text-indigo-600" />
              <span>PDF Bill</span>
            </button>

            <SmartPrintButton
              invoiceId={lastInvoice?.id && /^\d+$/.test(lastInvoice.id) ? Number(lastInvoice.id) : undefined}
              label="Print"
              variant="secondary"
              className="flex-col p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 h-auto"
              onPrinted={() => {}}
            />
          </div>

          <button
            onClick={() => {
              setShowSuccessModal(false);
              clearCart();
            }}
            className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all"
          >
            Start Next Bill (F2)
          </button>
        </div>
      </Modal>

      {/* WHATSAPP MODAL */}
      <Modal
        isOpen={showWhatsAppModal}
        onClose={() => setShowWhatsAppModal(false)}
        title="Send Invoice via WhatsApp"
        maxWidth="md"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Customer Phone Number</label>
            <input
              type="text"
              value={waPhone}
              onChange={(e) => setWaPhone(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-semibold"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Message Preview</label>
            <textarea
              rows={5}
              readOnly
              value={
                lastInvoice
                  ? whatsappService.generateMessagePreview(
                      {
                        customerName: lastInvoice.customerName,
                        phone: waPhone,
                        invoiceNumber: lastInvoice.invoiceNumber,
                        grandTotal: lastInvoice.grandTotal,
                      },
                      businessProfile.storeName || 'Master Billing'
                    )
                  : ''
              }
              className="w-full p-3 bg-emerald-50/50 border border-emerald-200 rounded-lg text-xs font-mono text-slate-800"
            />
          </div>
          <button
            onClick={handleSendWhatsApp}
            disabled={isSendingWhatsApp}
            className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2"
          >
            <Send className="w-4 h-4" />
            <span>{isSendingWhatsApp ? 'Sending via WhatsApp...' : 'Send WhatsApp Invoice'}</span>
          </button>
        </div>
      </Modal>

      {/* EMAIL MODAL */}
      <Modal isOpen={showEmailModal} onClose={() => setShowEmailModal(false)} title="Send Invoice via Email" maxWidth="md">
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Customer Email Address</label>
            <input
              type="email"
              value={emailTo}
              onChange={(e) => setEmailTo(e.target.value)}
              placeholder="customer@example.com"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium"
            />
          </div>
          <button
            onClick={handleSendEmail}
            disabled={isSendingEmail}
            className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs"
          >
            {isSendingEmail ? 'Sending Email...' : 'Send Email Invoice'}
          </button>
        </div>
      </Modal>

      {/* ADD CUSTOMER MODAL */}
      <Modal
        isOpen={showAddCustomerModal}
        onClose={() => setShowAddCustomerModal(false)}
        title="Add New Customer (F4)"
        maxWidth="md"
      >
        <form onSubmit={handleCreateCustomer} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Customer Full Name *</label>
            <input
              type="text"
              required
              value={newCustName}
              onChange={(e) => setNewCustName(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number *</label>
            <input
              type="text"
              required
              value={newCustPhone}
              onChange={(e) => setNewCustPhone(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">GSTIN Number (Optional)</label>
            <input
              type="text"
              value={newCustGstin}
              onChange={(e) => setNewCustGstin(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono uppercase"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md"
          >
            Save Customer & Select
          </button>
        </form>
      </Modal>
    </div>
  );
};
