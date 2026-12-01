import 'package:flutter/material.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../data/services/api_service.dart';

class RegisterSessionScreen extends StatefulWidget {
  const RegisterSessionScreen({super.key});

  @override
  State<RegisterSessionScreen> createState() => _RegisterSessionScreenState();
}

class _RegisterSessionScreenState extends State<RegisterSessionScreen> {
  final ApiService _api = ApiService();
  Map<String, dynamic>? _current;
  List<dynamic> _history = [];
  Map<String, dynamic>? _zReport;
  bool _loading = true;

  final _nameCtrl = TextEditingController(text: 'Mobile POS Counter');
  final _openingCtrl = TextEditingController(text: '1000');

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _openingCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final curRes = await _api.get('/cash-registers/current');
      final histRes = await _api.get('/cash-registers/history');
      final cur = curRes.data['data'];
      final hist = (histRes.data['data'] ?? []) as List<dynamic>;
      Map<String, dynamic>? zr;
      if (cur != null && cur['id'] != null) {
        final zRes = await _api.get('/cash-registers/${cur['id']}/z-report');
        zr = zRes.data['data'];
      }
      if (mounted) {
        setState(() {
          _current = cur;
          _history = hist;
          _zReport = zr;
          _loading = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _openRegister() async {
    try {
      await _api.post('/cash-registers/open', data: {
        'registerName': _nameCtrl.text.trim(),
        'openingBalance': double.tryParse(_openingCtrl.text) ?? 0,
      });
      await _load();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Register opened successfully')),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Failed to open register: $e')),
        );
      }
    }
  }

  Future<void> _showCloseDialog() async {
    if (_current == null) return;
    final ctrl = TextEditingController(text: (_current!['expectedCash'] ?? 0).toString());
    await showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Close Cash Register'),
        content: TextField(
          controller: ctrl,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(labelText: 'Actual Cash Counted'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          ElevatedButton(
            onPressed: () async {
              Navigator.pop(ctx);
              await _api.post('/cash-registers/close', data: {
                'registerId': _current!['id'],
                'closingBalance': double.tryParse(ctrl.text) ?? 0,
              });
              await _load();
            },
            child: const Text('Close & Z-Report'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Cash Register & Z-Report')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _load,
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  if (_current == null)
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            const Text('Open Register Shift', style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
                            const SizedBox(height: 12),
                            TextField(controller: _nameCtrl, decoration: const InputDecoration(labelText: 'Register Name')),
                            const SizedBox(height: 10),
                            TextField(
                              controller: _openingCtrl,
                              keyboardType: TextInputType.number,
                              decoration: const InputDecoration(labelText: 'Opening Cash Float'),
                            ),
                            const SizedBox(height: 14),
                            ElevatedButton(onPressed: _openRegister, child: const Text('Open Register')),
                          ],
                        ),
                      ),
                    )
                  else
                    Card(
                      color: Colors.green.shade50,
                      child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text(_current!['registerName'] ?? 'POS Register',
                                    style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
                                const Chip(label: Text('OPEN')),
                              ],
                            ),
                            const SizedBox(height: 8),
                            Text('Expected Cash: ${AppFormatters.formatCurrency((_current!['expectedCash'] ?? 0).toDouble())}'),
                            Text('Total Sales: ${AppFormatters.formatCurrency((_current!['totalSales'] ?? 0).toDouble())}'),
                            const SizedBox(height: 12),
                            ElevatedButton.icon(
                              onPressed: _showCloseDialog,
                              icon: const Icon(Icons.lock_outline),
                              label: const Text('Close Register & View Z-Report'),
                              style: ElevatedButton.styleFrom(backgroundColor: AppTheme.errorColor, foregroundColor: Colors.white),
                            ),
                          ],
                        ),
                      ),
                    ),
                  if (_zReport != null) ...[
                    const SizedBox(height: 16),
                    const Text('Live Z-Report Summary', style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold)),
                    const SizedBox(height: 8),
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(14),
                        child: Column(
                          children: [
                            _row('Invoices', '${_zReport!['invoiceCount'] ?? 0}'),
                            _row('Cash Sales', AppFormatters.formatCurrency((_zReport!['cashSales'] ?? 0).toDouble())),
                            _row('UPI Sales', AppFormatters.formatCurrency((_zReport!['upiSales'] ?? 0).toDouble())),
                            _row('Card Sales', AppFormatters.formatCurrency((_zReport!['cardSales'] ?? 0).toDouble())),
                            _row('Expected Drawer Cash', AppFormatters.formatCurrency((_zReport!['expectedCashInDrawer'] ?? 0).toDouble())),
                          ],
                        ),
                      ),
                    ),
                  ],
                  const SizedBox(height: 16),
                  const Text('Shift History', style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold)),
                  const SizedBox(height: 8),
                  ..._history.map((h) => Card(
                        child: ListTile(
                          title: Text(h['registerName'] ?? 'Register'),
                          subtitle: Text('${h['status']} • Sales: ₹${h['totalSales'] ?? 0}'),
                          trailing: Text('Var: ₹${h['variance'] ?? 0}'),
                        ),
                      )),
                ],
              ),
            ),
    );
  }

  Widget _row(String label, String value) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [Text(label), Text(value, style: const TextStyle(fontWeight: FontWeight.bold))],
        ),
      );
}
