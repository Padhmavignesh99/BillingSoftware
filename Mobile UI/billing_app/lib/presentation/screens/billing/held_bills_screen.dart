import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../data/providers/billing_provider.dart';
import '../../../data/providers/settings_provider.dart';

class HeldBillsScreen extends StatelessWidget {
  const HeldBillsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final billing = context.watch<BillingProvider>();
    final sym = context.watch<SettingsProvider>().currencySymbol;

    return Scaffold(
      appBar: AppBar(title: Text('Held Bills (${billing.heldBills.length})')),
      body: billing.heldBills.isEmpty
          ? const Center(
              child: Text(
                'No held bills in queue.\nHold a cart from Billing POS to serve another customer.',
                textAlign: TextAlign.center,
                style: TextStyle(color: AppTheme.textMuted),
              ),
            )
          : ListView.separated(
              padding: const EdgeInsets.all(16),
              itemCount: billing.heldBills.length,
              separatorBuilder: (_, __) => const SizedBox(height: 10),
              itemBuilder: (_, idx) {
                final bill = billing.heldBills[idx];
                return Card(
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text(bill.billNumber, style: const TextStyle(fontWeight: FontWeight.bold, color: AppTheme.primaryColor)),
                            Text(AppFormatters.formatCurrency(bill.grandTotal, symbol: sym),
                                style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
                          ],
                        ),
                        const SizedBox(height: 4),
                        Text('${bill.customerName} • ${bill.items.length} items • ${bill.heldAt}',
                            style: const TextStyle(color: AppTheme.textMuted, fontSize: 12)),
                        const SizedBox(height: 10),
                        Row(
                          children: [
                            Expanded(
                              child: ElevatedButton(
                                onPressed: () async {
                                  await billing.resumeHeldBill(bill.id);
                                  if (context.mounted) context.go('/billing');
                                },
                                child: const Text('Recall & Resume'),
                              ),
                            ),
                            const SizedBox(width: 8),
                            IconButton(
                              icon: const Icon(Icons.delete_outline, color: AppTheme.errorColor),
                              onPressed: () => billing.deleteHeldBill(bill.id),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                );
              },
            ),
    );
  }
}
