import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/customer_model.dart';
import '../models/invoice_model.dart';
import '../models/product_model.dart';
import '../services/api_service.dart';

class CartItem {
  final ProductResponse product;
  double quantity;
  double unitPrice;
  double discount;
  double taxPercent;

  CartItem({
    required this.product,
    this.quantity = 1,
    required this.unitPrice,
    this.discount = 0.0,
    double? taxPercent,
  }) : taxPercent = taxPercent ?? product.taxPercentage ?? 0.0;

  double get subTotal => (unitPrice * quantity) - discount;
  double get taxAmount => subTotal * (taxPercent / 100);
  double get totalPrice => subTotal + taxAmount;

  InvoiceItemResponse toInvoiceItem() {
    return InvoiceItemResponse(
      productId: product.id,
      productName: product.name,
      hsnCode: product.hsnCode,
      quantity: quantity,
      unitPrice: unitPrice,
      discountAmount: discount,
      taxAmount: taxAmount,
      taxPercentage: taxPercent,
      totalPrice: totalPrice,
    );
  }

  Map<String, dynamic> toHeldJson() => {
        'product': product.toJson(),
        'quantity': quantity,
        'unitPrice': unitPrice,
        'discount': discount,
        'taxPercent': taxPercent,
      };

  factory CartItem.fromHeldJson(Map<String, dynamic> json) => CartItem(
        product: ProductResponse.fromJson(json['product'] as Map<String, dynamic>),
        quantity: ((json['quantity'] ?? 1) as num).toDouble(),
        unitPrice: ((json['unitPrice'] ?? 0) as num).toDouble(),
        discount: ((json['discount'] ?? 0) as num).toDouble(),
        taxPercent: ((json['taxPercent'] ?? 0) as num).toDouble(),
      );
}

class HeldBillModel {
  final String id;
  final String billNumber;
  final String customerName;
  final String customerPhone;
  final List<CartItem> items;
  final double grandTotal;
  final String heldAt;
  final String? note;

  HeldBillModel({
    required this.id,
    required this.billNumber,
    required this.customerName,
    required this.customerPhone,
    required this.items,
    required this.grandTotal,
    required this.heldAt,
    this.note,
  });

  Map<String, dynamic> toJson() => {
        'id': id,
        'billNumber': billNumber,
        'customerName': customerName,
        'customerPhone': customerPhone,
        'items': items.map((e) => e.toHeldJson()).toList(),
        'grandTotal': grandTotal,
        'heldAt': heldAt,
        'note': note,
      };

  factory HeldBillModel.fromJson(Map<String, dynamic> json) => HeldBillModel(
        id: (json['id'] ?? '').toString(),
        billNumber: json['billNumber'] ?? '',
        customerName: json['customerName'] ?? 'Walk-in Customer',
        customerPhone: json['customerPhone'] ?? '',
        items: ((json['items'] ?? []) as List<dynamic>)
            .map((e) => CartItem.fromHeldJson(e as Map<String, dynamic>))
            .toList(),
        grandTotal: ((json['grandTotal'] ?? 0) as num).toDouble(),
        heldAt: json['heldAt'] ?? '',
        note: json['note'],
      );
}

class BillingProvider with ChangeNotifier {
  final ApiService _api = ApiService();
  static const String _heldKey = 'pos_held_bills_v1';
  static const String _offlineQueueKey = 'pos_offline_queue_v1';

  final List<CartItem> _cart = [];
  final List<HeldBillModel> _heldBills = [];
  int _pendingOfflineCount = 0;

  CustomerResponse? _selectedCustomer;
  String _customerName = 'Walk-in Customer';
  String _customerPhone = '';
  String _paymentMethod = 'Cash';
  double _overallDiscount = 0.0;
  String _notes = '';
  bool _isProcessing = false;
  String? _lastInvoiceNumber;

  BillingProvider() {
    _loadLocalState();
  }

  List<CartItem> get cart => List.unmodifiable(_cart);
  List<HeldBillModel> get heldBills => List.unmodifiable(_heldBills);
  int get pendingOfflineCount => _pendingOfflineCount;
  CustomerResponse? get selectedCustomer => _selectedCustomer;
  String get customerName => _customerName;
  String get customerPhone => _customerPhone;
  String get paymentMethod => _paymentMethod;
  double get overallDiscount => _overallDiscount;
  String get notes => _notes;
  bool get isProcessing => _isProcessing;
  String? get lastInvoiceNumber => _lastInvoiceNumber;

  int get itemCount => _cart.fold(0, (sum, item) => sum + item.quantity.toInt());

  double get subTotal => _cart.fold(0.0, (sum, item) => sum + (item.unitPrice * item.quantity));
  double get itemDiscountTotal => _cart.fold(0.0, (sum, item) => sum + item.discount);
  double get totalDiscount => itemDiscountTotal + _overallDiscount;
  double get totalTax => _cart.fold(0.0, (sum, item) => sum + item.taxAmount);
  double get totalAmount => (subTotal - totalDiscount + totalTax).clamp(0.0, double.infinity);

  Future<void> _loadLocalState() async {
    final prefs = await SharedPreferences.getInstance();
    final heldRaw = prefs.getString(_heldKey);
    if (heldRaw != null) {
      try {
        final decoded = jsonDecode(heldRaw) as List<dynamic>;
        _heldBills
          ..clear()
          ..addAll(decoded.map((e) => HeldBillModel.fromJson(e as Map<String, dynamic>)));
      } catch (_) {}
    }
    final queueRaw = prefs.getString(_offlineQueueKey);
    if (queueRaw != null) {
      try {
        final decoded = jsonDecode(queueRaw) as List<dynamic>;
        _pendingOfflineCount = decoded.length;
      } catch (_) {}
    }
    notifyListeners();
  }

  Future<void> _saveHeldBills() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_heldKey, jsonEncode(_heldBills.map((e) => e.toJson()).toList()));
  }

  void addToCart(ProductResponse product, {double qty = 1, double? customPrice}) {
    final existingIndex = _cart.indexWhere((item) => item.product.id == product.id);
    if (existingIndex >= 0) {
      _cart[existingIndex].quantity += qty;
      if (customPrice != null) _cart[existingIndex].unitPrice = customPrice;
    } else {
      _cart.add(CartItem(
        product: product,
        quantity: qty,
        unitPrice: customPrice ?? product.sellingPrice,
      ));
    }
    notifyListeners();
  }

  ProductResponse? addByBarcode(String code, List<ProductResponse> catalog) {
    final normalized = code.trim().toLowerCase();
    if (normalized.isEmpty) return null;
    for (final p in catalog) {
      if ((p.barcode?.toLowerCase() == normalized) || (p.sku?.toLowerCase() == normalized)) {
        addToCart(p);
        return p;
      }
    }
    return null;
  }

  Future<HeldBillModel?> holdCurrentBill({String? note}) async {
    if (_cart.isEmpty) return null;
    final held = HeldBillModel(
      id: 'held-${DateTime.now().millisecondsSinceEpoch}',
      billNumber: 'HOLD-${_heldBills.length + 1}',
      customerName: _customerName,
      customerPhone: _customerPhone,
      items: List<CartItem>.from(_cart),
      grandTotal: totalAmount,
      heldAt: TimeOfDay.now().format(_DummyContextPlaceholder()),
      note: note,
    );
    _heldBills.insert(0, held);
    await _saveHeldBills();
    try {
      await _api.post('/held-bills', data: {
        'billNumber': held.billNumber,
        'customerId': _selectedCustomer?.id,
        'customerName': held.customerName,
        'customerPhone': held.customerPhone,
        'itemsJson': jsonEncode(_cart.map((e) => e.toHeldJson()).toList()),
        'subtotal': subTotal,
        'discountAmount': totalDiscount,
        'taxAmount': totalTax,
        'grandTotal': totalAmount,
        'note': note,
      });
    } catch (_) {}
    clearCart();
    return held;
  }

  Future<void> resumeHeldBill(String heldId) async {
    final idx = _heldBills.indexWhere((b) => b.id == heldId);
    if (idx < 0) return;
    final bill = _heldBills.removeAt(idx);
    _cart
      ..clear()
      ..addAll(bill.items);
    _customerName = bill.customerName;
    _customerPhone = bill.customerPhone;
    await _saveHeldBills();
    notifyListeners();
  }

  Future<void> deleteHeldBill(String heldId) async {
    _heldBills.removeWhere((b) => b.id == heldId);
    await _saveHeldBills();
    notifyListeners();
  }

  void removeFromCart(int productId) {
    _cart.removeWhere((item) => item.product.id == productId);
    notifyListeners();
  }

  void updateQuantity(int productId, double quantity) {
    final index = _cart.indexWhere((item) => item.product.id == productId);
    if (index >= 0) {
      if (quantity <= 0) {
        _cart.removeAt(index);
      } else {
        _cart[index].quantity = quantity;
      }
      notifyListeners();
    }
  }

  void updateItemDiscount(int productId, double discount) {
    final index = _cart.indexWhere((item) => item.product.id == productId);
    if (index >= 0) {
      _cart[index].discount = discount;
      notifyListeners();
    }
  }

  void setCustomer(CustomerResponse? customer) {
    _selectedCustomer = customer;
    if (customer != null) {
      _customerName = customer.name;
      _customerPhone = customer.phone ?? '';
    } else {
      _customerName = 'Walk-in Customer';
      _customerPhone = '';
    }
    notifyListeners();
  }

  void setCustomCustomer(String name, String phone) {
    _selectedCustomer = null;
    _customerName = name.isEmpty ? 'Walk-in Customer' : name;
    _customerPhone = phone;
    notifyListeners();
  }

  void setPaymentMethod(String method) {
    _paymentMethod = method;
    notifyListeners();
  }

  void setOverallDiscount(double discount) {
    _overallDiscount = discount;
    notifyListeners();
  }

  void setNotes(String noteText) {
    _notes = noteText;
    notifyListeners();
  }

  Future<InvoiceResponse?> checkout() async {
    if (_cart.isEmpty) return null;

    _isProcessing = true;
    notifyListeners();

    final clientTxId = 'mob-${DateTime.now().millisecondsSinceEpoch}';
    final items = _cart.map((c) => c.toInvoiceItem()).toList();
    final billRequest = POSBillRequest(
      customerId: _selectedCustomer?.id,
      customerName: _customerName,
      customerPhone: _customerPhone,
      items: items,
      discountAmount: totalDiscount,
      paymentMethod: _paymentMethod,
      paidAmount: totalAmount,
      notes: _notes,
    );

    try {
      final response = await _api.post('/pos/bill', data: billRequest.toJson());
      InvoiceResponse createdInvoice;

      if (response.statusCode == 200 && response.data != null) {
        final data = response.data['data'] ?? response.data['Data'] ?? response.data;
        createdInvoice = InvoiceResponse.fromJson(data);
      } else {
        createdInvoice = _createLocalInvoice();
      }

      _lastInvoiceNumber = createdInvoice.invoiceNumber;
      clearCart();
      _isProcessing = false;
      notifyListeners();
      return createdInvoice;
    } catch (e) {
      // Queue for offline sync in SharedPreferences
      await _queueOfflineSale(clientTxId, billRequest);
      final createdInvoice = _createLocalInvoice();
      _lastInvoiceNumber = createdInvoice.invoiceNumber;
      clearCart();
      _isProcessing = false;
      notifyListeners();
      return createdInvoice;
    }
  }

  Future<void> _queueOfflineSale(String clientTxId, POSBillRequest req) async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_offlineQueueKey);
    final List<dynamic> queue = raw != null ? (jsonDecode(raw) as List<dynamic>) : [];
    queue.add({
      'clientTransactionId': clientTxId,
      'createdOfflineAt': DateTime.now().toIso8601String(),
      'invoice': {
        'customerId': req.customerId,
        'discountAmount': req.discountAmount,
        'notes': req.notes,
        'items': req.items
            .map((i) => {
                  'productId': i.productId,
                  'quantity': i.quantity,
                  'unitPrice': i.unitPrice,
                })
            .toList(),
      },
    });
    await prefs.setString(_offlineQueueKey, jsonEncode(queue));
    _pendingOfflineCount = queue.length;
  }

  Future<int> syncOfflineBills() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_offlineQueueKey);
    if (raw == null) return 0;
    final List<dynamic> queue = jsonDecode(raw) as List<dynamic>;
    if (queue.isEmpty) return 0;

    final response = await _api.post('/pos/sync-offline', data: {'transactions': queue});
    if (response.statusCode == 200) {
      await prefs.remove(_offlineQueueKey);
      _pendingOfflineCount = 0;
      notifyListeners();
      return queue.length;
    }
    return 0;
  }

  InvoiceResponse _createLocalInvoice() {
    final invNum = 'OFF-${DateTime.now().millisecondsSinceEpoch.toString().substring(7)}';
    return InvoiceResponse(
      id: DateTime.now().millisecondsSinceEpoch ~/ 1000,
      customerId: _selectedCustomer?.id,
      invoiceNumber: invNum,
      customerName: _customerName,
      customerPhone: _customerPhone,
      invoiceDate: DateTime.now(),
      subTotal: subTotal,
      taxAmount: totalTax,
      discountAmount: totalDiscount,
      totalAmount: totalAmount,
      paidAmount: totalAmount,
      status: 'Paid',
      paymentMethodName: _paymentMethod,
      items: _cart.map((c) => c.toInvoiceItem()).toList(),
    );
  }

  void clearCart() {
    _cart.clear();
    _selectedCustomer = null;
    _customerName = 'Walk-in Customer';
    _customerPhone = '';
    _paymentMethod = 'Cash';
    _overallDiscount = 0.0;
    _notes = '';
    notifyListeners();
  }
}

class _DummyContextPlaceholder implements BuildContext {
  @override
  dynamic noSuchMethod(Invocation invocation) => null;
}
