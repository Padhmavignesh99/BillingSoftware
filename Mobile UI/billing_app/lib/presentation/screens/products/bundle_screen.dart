import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../../../core/utils/formatters.dart';
import '../../../data/providers/billing_provider.dart';
import '../../../data/providers/product_provider.dart';
import '../../../data/providers/settings_provider.dart';
import '../../../data/services/api_service.dart';

class BundleScreen extends StatefulWidget {
  const BundleScreen({super.key});

  @override
  State<BundleScreen> createState() => _BundleScreenState();
}

class _BundleScreenState extends State<BundleScreen> {
  final ApiService _api = ApiService();
  List<dynamic> _bundles = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final res = await _api.get('/product-bundles');
      if (mounted) {
        setState(() {
          _bundles = (res.data['data'] ?? []) as List<dynamic>;
          _loading = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final sym = context.watch<SettingsProvider>().currencySymbol;
    final billing = context.read<BillingProvider>();
    final products = context.read<ProductProvider>().products;

    return Scaffold(
      appBar: AppBar(title: const Text('Product Bundles & Combos')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _bundles.isEmpty
              ? const Center(child: Text('No bundles configured yet.'))
              : ListView.builder(
                  padding: const EdgeInsets.all(14),
                  itemCount: _bundles.length,
                  itemBuilder: (_, i) {
                    final b = _bundles[i];
                    final price = ((b['bundlePrice'] ?? 0) as num).toDouble();
                    final regular = ((b['regularTotal'] ?? price) as num).toDouble();
                    return Card(
                      child: ListTile(
                        title: Text(b['name'] ?? 'Bundle', style: const TextStyle(fontWeight: FontWeight.bold)),
                        subtitle: Text('${(b['items'] as List?)?.length ?? 0} items • Save ${AppFormatters.formatCurrency((regular - price).clamp(0, double.infinity), symbol: sym)}'),
                        trailing: ElevatedButton(
                          onPressed: () {
                            final factor = regular > 0 ? price / regular : 1.0;
                            for (final item in (b['items'] as List? ?? [])) {
                              final pid = item['productId'];
                              final qty = ((item['quantity'] ?? 1) as num).toDouble();
                              final match = products.where((p) => p.id == pid).toList();
                              if (match.isNotEmpty) {
                                billing.addToCart(match.first, qty: qty, customPrice: match.first.sellingPrice * factor);
                              }
                            }
                            context.go('/billing');
                          },
                          child: Text(AppFormatters.formatCurrency(price, symbol: sym)),
                        ),
                      ),
                    );
                  },
                ),
    );
  }
}
