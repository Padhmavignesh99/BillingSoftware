import 'package:flutter/material.dart';
import '../../../data/services/api_service.dart';

class StockTransferScreen extends StatefulWidget {
  const StockTransferScreen({super.key});

  @override
  State<StockTransferScreen> createState() => _StockTransferScreenState();
}

class _StockTransferScreenState extends State<StockTransferScreen> {
  final ApiService _api = ApiService();
  List<dynamic> _transfers = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final res = await _api.get('/stock-transfers');
      if (mounted) {
        setState(() {
          _transfers = (res.data['data'] ?? []) as List<dynamic>;
          _loading = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _updateStatus(int id, String status) async {
    await _api.put('/stock-transfers/$id/status', data: '"$status"');
    await _load();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Inter-Store Stock Transfers')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _transfers.isEmpty
              ? const Center(child: Text('No stock transfers found.'))
              : RefreshIndicator(
                  onRefresh: _load,
                  child: ListView.builder(
                    padding: const EdgeInsets.all(14),
                    itemCount: _transfers.length,
                    itemBuilder: (_, i) {
                      final t = _transfers[i];
                      final status = (t['status'] ?? 'Pending').toString();
                      return Card(
                        child: ListTile(
                          title: Text('${t['transferNumber'] ?? 'TRF'} • Qty: ${t['quantity']}'),
                          subtitle: Text('Branch #${t['fromBranchId']} → Branch #${t['toBranchId']} • $status'),
                          trailing: status != 'Received'
                              ? TextButton(
                                  onPressed: () => _updateStatus(t['id'], 'Received'),
                                  child: const Text('Receive'),
                                )
                              : const Icon(Icons.check_circle, color: Colors.green),
                        ),
                      );
                    },
                  ),
                ),
    );
  }
}
