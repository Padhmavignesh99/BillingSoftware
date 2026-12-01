using System.Text.Json;
using MasterBilling.API.Data;
using MasterBilling.API.DTOs.Requests;
using MasterBilling.API.Models.Entities;
using MasterBilling.API.Models.Enums;
using MasterBilling.API.Services.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace MasterBilling.API.Services.Implementations
{
    // ── 1. HELD BILLS SERVICE ─────────────────────────────────────────────────
    public class HeldBillService : IHeldBillService
    {
        private readonly ApplicationDbContext _c;
        public HeldBillService(ApplicationDbContext c) { _c = c; }

        public async Task<List<HeldBillResponse>> GetAllAsync(int tenantId)
        {
            return await _c.HeldBills
                .Where(h => h.TenantId == tenantId)
                .OrderByDescending(h => h.HeldAt)
                .Select(h => Map(h))
                .ToListAsync();
        }

        public async Task<HeldBillResponse?> GetByIdAsync(int id, int tenantId)
        {
            var h = await _c.HeldBills.FirstOrDefaultAsync(x => x.Id == id && x.TenantId == tenantId);
            return h == null ? null : Map(h);
        }

        public async Task<HeldBillResponse> CreateAsync(CreateHeldBillRequest req, int tenantId, string? cashierName)
        {
            var count = await _c.HeldBills.IgnoreQueryFilters().CountAsync(h => h.TenantId == tenantId);
            var entity = new HeldBill
            {
                BillNumber = string.IsNullOrWhiteSpace(req.BillNumber) ? $"HOLD-{count + 1:D3}" : req.BillNumber,
                CustomerId = req.CustomerId,
                CustomerName = string.IsNullOrWhiteSpace(req.CustomerName) ? "Walk-in Customer" : req.CustomerName,
                CustomerPhone = req.CustomerPhone,
                ItemsJson = string.IsNullOrWhiteSpace(req.ItemsJson) ? "[]" : req.ItemsJson,
                Subtotal = req.Subtotal,
                DiscountAmount = req.DiscountAmount,
                TaxAmount = req.TaxAmount,
                GrandTotal = req.GrandTotal,
                Note = req.Note,
                BranchId = req.BranchId,
                RegisterId = req.RegisterId,
                CashierName = cashierName,
                HeldAt = DateTime.UtcNow,
                TenantId = tenantId,
            };
            _c.HeldBills.Add(entity);
            await _c.SaveChangesAsync();
            return Map(entity);
        }

        public async Task<bool> DeleteAsync(int id, int tenantId)
        {
            var h = await _c.HeldBills.FirstOrDefaultAsync(x => x.Id == id && x.TenantId == tenantId);
            if (h == null) return false;
            h.IsDeleted = true;
            await _c.SaveChangesAsync();
            return true;
        }

        private static HeldBillResponse Map(HeldBill h) => new()
        {
            Id = h.Id,
            BillNumber = h.BillNumber,
            CustomerId = h.CustomerId,
            CustomerName = h.CustomerName,
            CustomerPhone = h.CustomerPhone,
            ItemsJson = h.ItemsJson,
            Subtotal = h.Subtotal,
            DiscountAmount = h.DiscountAmount,
            TaxAmount = h.TaxAmount,
            GrandTotal = h.GrandTotal,
            Note = h.Note,
            BranchId = h.BranchId,
            RegisterId = h.RegisterId,
            CashierName = h.CashierName,
            HeldAt = h.HeldAt,
        };
    }

    // ── 2. CASH REGISTER SESSION & Z-REPORT SERVICE ───────────────────────────
    public class CashRegisterSessionService : ICashRegisterSessionService
    {
        private readonly ApplicationDbContext _c;
        public CashRegisterSessionService(ApplicationDbContext c) { _c = c; }

        public async Task<CashRegisterSessionResponse> OpenAsync(OpenCashRegisterRequest r, int tenantId, int userId)
        {
            var existing = await _c.CashRegisters.FirstOrDefaultAsync(x =>
                x.TenantId == tenantId && x.OpenedByUserId == userId && x.Status == CashRegisterStatus.Open);
            if (existing != null)
                throw new InvalidOperationException($"Register '{existing.RegisterName}' is already open.");

            var reg = new CashRegister
            {
                RegisterName = string.IsNullOrWhiteSpace(r.RegisterName) ? "Main POS Register" : r.RegisterName,
                OpeningBalance = r.OpeningBalance,
                BranchId = r.BranchId,
                OpenedByUserId = userId,
                OpenedAt = DateTime.UtcNow,
                Status = CashRegisterStatus.Open,
                TenantId = tenantId,
            };
            _c.CashRegisters.Add(reg);
            await _c.SaveChangesAsync();
            return await MapAsync(reg);
        }

        public async Task<CashRegisterSessionResponse> CloseAsync(CloseCashRegisterRequest r, int tenantId, int userId)
        {
            var reg = await _c.CashRegisters.FirstOrDefaultAsync(x => x.Id == r.RegisterId && x.TenantId == tenantId)
                ?? throw new KeyNotFoundException("Register session not found");

            if (reg.Status == CashRegisterStatus.Closed)
                throw new InvalidOperationException("Register session is already closed.");

            // Reconcile totals from invoices linked to this register or created during this session window
            var sessionInvoices = await _c.Invoices
                .Where(i => i.TenantId == tenantId &&
                            (i.CashRegisterId == reg.Id ||
                             (i.CashRegisterId == null && i.InvoiceDate >= reg.OpenedAt &&
                              (reg.BranchId == null || i.BranchId == reg.BranchId))))
                .ToListAsync();

            if (sessionInvoices.Count > 0)
            {
                reg.TotalSales = sessionInvoices.Sum(i => i.TotalAmount);
                reg.TotalCash = sessionInvoices.Where(i => i.PaymentMethod == PaymentMethod.Cash).Sum(i => i.TotalAmount);
                reg.TotalUPI = sessionInvoices.Where(i => i.PaymentMethod == PaymentMethod.UPI).Sum(i => i.TotalAmount);
                reg.TotalCard = sessionInvoices.Where(i => i.PaymentMethod == PaymentMethod.CreditCard || i.PaymentMethod == PaymentMethod.DebitCard).Sum(i => i.TotalAmount);
                reg.TotalOther = reg.TotalSales - reg.TotalCash - reg.TotalUPI - reg.TotalCard;
            }

            var returnsSum = await _c.SalesReturns
                .Where(sr => sr.TenantId == tenantId && sr.ReturnDate >= reg.OpenedAt)
                .SumAsync(sr => sr.TotalAmount);
            reg.TotalRefunds = returnsSum;

            reg.ClosingBalance = r.ClosingBalance;
            reg.ClosedByUserId = userId;
            reg.ClosedAt = DateTime.UtcNow;
            reg.Status = CashRegisterStatus.Closed;
            reg.Notes = r.Notes;
            await _c.SaveChangesAsync();
            return await MapAsync(reg);
        }

        public async Task<CashRegisterSessionResponse?> GetCurrentAsync(int tenantId, int userId)
        {
            var reg = await _c.CashRegisters
                .Where(r => r.TenantId == tenantId && r.Status == CashRegisterStatus.Open)
                .OrderByDescending(r => r.OpenedByUserId == userId)
                .ThenByDescending(r => r.OpenedAt)
                .FirstOrDefaultAsync();
            return reg == null ? null : await MapAsync(reg);
        }

        public async Task<List<CashRegisterSessionResponse>> GetHistoryAsync(int tenantId)
        {
            var list = await _c.CashRegisters
                .Where(r => r.TenantId == tenantId)
                .OrderByDescending(r => r.OpenedAt)
                .Take(50)
                .ToListAsync();

            var result = new List<CashRegisterSessionResponse>(list.Count);
            foreach (var r in list) result.Add(await MapAsync(r));
            return result;
        }

        public async Task<CashMovementResponse> RecordCashMovementAsync(CashMovementRequest r, int tenantId, int userId, string? userName)
        {
            var reg = await _c.CashRegisters.FirstOrDefaultAsync(x => x.Id == r.RegisterId && x.TenantId == tenantId)
                ?? throw new KeyNotFoundException("Register session not found");
            if (reg.Status != CashRegisterStatus.Open)
                throw new InvalidOperationException("Cannot record cash movement on a closed register.");
            if (r.Amount <= 0)
                throw new ArgumentException("Amount must be positive.");

            var movement = new CashMovement
            {
                CashRegisterId = reg.Id,
                MovementType = r.MovementType,
                Amount = r.Amount,
                Reason = r.Reason,
                PerformedByUserId = userId,
                PerformedByName = userName,
                OccurredAt = DateTime.UtcNow,
                TenantId = tenantId,
            };
            _c.CashMovements.Add(movement);

            if (r.MovementType.Equals("CashIn", StringComparison.OrdinalIgnoreCase))
                reg.TotalCashIn += r.Amount;
            else
                reg.TotalCashOut += r.Amount;

            await _c.SaveChangesAsync();
            return new CashMovementResponse
            {
                Id = movement.Id,
                MovementType = movement.MovementType,
                Amount = movement.Amount,
                Reason = movement.Reason,
                PerformedByName = movement.PerformedByName,
                OccurredAt = movement.OccurredAt,
            };
        }

        public async Task<ZReportResponse> GetZReportAsync(int registerId, int tenantId)
        {
            var reg = await _c.CashRegisters.FirstOrDefaultAsync(x => x.Id == registerId && x.TenantId == tenantId)
                ?? throw new KeyNotFoundException("Register session not found");

            var endTime = reg.ClosedAt ?? DateTime.UtcNow;
            var invoices = await _c.Invoices
                .Where(i => i.TenantId == tenantId &&
                            (i.CashRegisterId == reg.Id ||
                             (i.CashRegisterId == null && i.InvoiceDate >= reg.OpenedAt && i.InvoiceDate <= endTime &&
                              (reg.BranchId == null || i.BranchId == reg.BranchId))))
                .ToListAsync();

            var returns = await _c.SalesReturns
                .Where(sr => sr.TenantId == tenantId && sr.ReturnDate >= reg.OpenedAt && sr.ReturnDate <= endTime)
                .ToListAsync();

            var movements = await _c.CashMovements
                .Where(m => m.TenantId == tenantId && m.CashRegisterId == reg.Id)
                .OrderByDescending(m => m.OccurredAt)
                .Select(m => new CashMovementResponse
                {
                    Id = m.Id,
                    MovementType = m.MovementType,
                    Amount = m.Amount,
                    Reason = m.Reason,
                    PerformedByName = m.PerformedByName,
                    OccurredAt = m.OccurredAt,
                })
                .ToListAsync();

            var cashSales = invoices.Where(i => i.PaymentMethod == PaymentMethod.Cash).Sum(i => i.TotalAmount);
            var cardSales = invoices.Where(i => i.PaymentMethod == PaymentMethod.CreditCard || i.PaymentMethod == PaymentMethod.DebitCard).Sum(i => i.TotalAmount);
            var upiSales = invoices.Where(i => i.PaymentMethod == PaymentMethod.UPI).Sum(i => i.TotalAmount);
            var creditSales = invoices.Where(i => i.PaymentMethod == PaymentMethod.CustomerCredit).Sum(i => i.TotalAmount);
            var totalSales = invoices.Sum(i => i.TotalAmount);
            var otherSales = totalSales - cashSales - cardSales - upiSales - creditSales;
            var totalReturns = returns.Sum(r => r.TotalAmount);
            var expectedCash = reg.OpeningBalance + cashSales + reg.TotalCashIn - reg.TotalCashOut - totalReturns;
            var sessionDto = await MapAsync(reg);
            sessionDto.ExpectedCash = expectedCash;
            sessionDto.Variance = reg.Status == CashRegisterStatus.Closed ? reg.ClosingBalance - expectedCash : 0;

            return new ZReportResponse
            {
                Session = sessionDto,
                InvoiceCount = invoices.Count,
                ReturnCount = returns.Count,
                GrossSales = invoices.Sum(i => i.SubTotal + i.DiscountAmount),
                TotalDiscounts = invoices.Sum(i => i.DiscountAmount),
                TotalTax = invoices.Sum(i => i.TaxAmount),
                NetSales = totalSales,
                CashSales = cashSales,
                CardSales = cardSales,
                UPISales = upiSales,
                CreditSales = creditSales,
                OtherSales = otherSales,
                TotalReturns = totalReturns,
                TotalCashIn = reg.TotalCashIn,
                TotalCashOut = reg.TotalCashOut,
                ExpectedCashInDrawer = expectedCash,
                ActualCashCounted = reg.ClosingBalance,
                OverShortVariance = reg.Status == CashRegisterStatus.Closed ? reg.ClosingBalance - expectedCash : 0,
                Movements = movements,
            };
        }

        private async Task<CashRegisterSessionResponse> MapAsync(CashRegister reg)
        {
            var opener = await _c.Users.Where(u => u.Id == reg.OpenedByUserId).Select(u => u.FullName).FirstOrDefaultAsync();
            string? closer = null;
            if (reg.ClosedByUserId.HasValue)
                closer = await _c.Users.Where(u => u.Id == reg.ClosedByUserId.Value).Select(u => u.FullName).FirstOrDefaultAsync();
            string? branchName = null;
            if (reg.BranchId.HasValue)
                branchName = await _c.Branches.Where(b => b.Id == reg.BranchId.Value).Select(b => b.Name).FirstOrDefaultAsync();

            var expectedCash = reg.OpeningBalance + reg.TotalCash + reg.TotalCashIn - reg.TotalCashOut - reg.TotalRefunds;
            return new CashRegisterSessionResponse
            {
                Id = reg.Id,
                RegisterName = reg.RegisterName,
                BranchId = reg.BranchId,
                BranchName = branchName,
                OpenedByUserId = reg.OpenedByUserId,
                OpenedByName = opener,
                ClosedByUserId = reg.ClosedByUserId,
                ClosedByName = closer,
                OpeningBalance = reg.OpeningBalance,
                ClosingBalance = reg.ClosingBalance,
                ExpectedCash = expectedCash,
                Variance = reg.Status == CashRegisterStatus.Closed ? reg.ClosingBalance - expectedCash : 0,
                TotalSales = reg.TotalSales,
                TotalCash = reg.TotalCash,
                TotalUPI = reg.TotalUPI,
                TotalCard = reg.TotalCard,
                TotalOther = reg.TotalOther,
                TotalRefunds = reg.TotalRefunds,
                TotalCashIn = reg.TotalCashIn,
                TotalCashOut = reg.TotalCashOut,
                OpenedAt = reg.OpenedAt,
                ClosedAt = reg.ClosedAt,
                Status = reg.Status.ToString(),
                Notes = reg.Notes,
            };
        }
    }

    // ── 3. OFFLINE SYNC SERVICE ───────────────────────────────────────────────
    public class OfflineSyncService : IOfflineSyncService
    {
        private readonly ApplicationDbContext _c;
        private readonly IInvoiceService _invoiceService;
        public OfflineSyncService(ApplicationDbContext c, IInvoiceService invoiceService)
        {
            _c = c;
            _invoiceService = invoiceService;
        }

        public async Task<List<OfflineSyncItemResult>> SyncBatchAsync(OfflineSyncBatchRequest request, int tenantId)
        {
            var results = new List<OfflineSyncItemResult>();
            foreach (var tx in request.Transactions)
            {
                if (string.IsNullOrWhiteSpace(tx.ClientTransactionId))
                {
                    results.Add(new OfflineSyncItemResult
                    {
                        ClientTransactionId = tx.ClientTransactionId,
                        Success = false,
                        Error = "Missing ClientTransactionId",
                    });
                    continue;
                }

                // Deduplication check
                var existing = await _c.Invoices
                    .FirstOrDefaultAsync(i => i.TenantId == tenantId && i.ClientTransactionId == tx.ClientTransactionId);
                if (existing != null)
                {
                    results.Add(new OfflineSyncItemResult
                    {
                        ClientTransactionId = tx.ClientTransactionId,
                        Success = true,
                        AlreadySynced = true,
                        InvoiceId = existing.Id,
                        InvoiceNumber = existing.InvoiceNumber,
                    });
                    continue;
                }

                try
                {
                    tx.Invoice.ClientTransactionId = tx.ClientTransactionId;
                    tx.Invoice.InvoiceDate ??= tx.CreatedOfflineAt;
                    var created = await _invoiceService.CreateInvoiceAsync(tx.Invoice, tenantId);
                    results.Add(new OfflineSyncItemResult
                    {
                        ClientTransactionId = tx.ClientTransactionId,
                        Success = true,
                        AlreadySynced = false,
                        InvoiceId = created.Id,
                        InvoiceNumber = created.InvoiceNumber,
                    });
                }
                catch (Exception ex)
                {
                    results.Add(new OfflineSyncItemResult
                    {
                        ClientTransactionId = tx.ClientTransactionId,
                        Success = false,
                        Error = ex.Message,
                    });
                }
            }
            return results;
        }
    }

    // ── 4. PRODUCT BUNDLES SERVICE ────────────────────────────────────────────
    public class ProductBundleService : IProductBundleService
    {
        private readonly ApplicationDbContext _c;
        public ProductBundleService(ApplicationDbContext c) { _c = c; }

        public async Task<List<ProductBundleResponse>> GetAllAsync(int tenantId)
        {
            var bundles = await _c.ProductBundles
                .Include(b => b.Items)
                .ThenInclude(i => i.Product)
                .Where(b => b.TenantId == tenantId)
                .OrderByDescending(b => b.CreatedAt)
                .ToListAsync();
            return bundles.Select(Map).ToList();
        }

        public async Task<ProductBundleResponse?> GetByIdAsync(int id, int tenantId)
        {
            var b = await _c.ProductBundles
                .Include(x => x.Items)
                .ThenInclude(i => i.Product)
                .FirstOrDefaultAsync(x => x.Id == id && x.TenantId == tenantId);
            return b == null ? null : Map(b);
        }

        public async Task<ProductBundleResponse> CreateAsync(CreateProductBundleRequest r, int tenantId)
        {
            if (r.Items.Count == 0) throw new ArgumentException("Bundle must include at least one item.");
            var bundle = new ProductBundle
            {
                Name = r.Name,
                SKU = r.SKU ?? $"BND-{DateTime.UtcNow:yyMMddHHmmss}",
                Barcode = r.Barcode,
                Description = r.Description,
                BundlePrice = r.BundlePrice,
                TaxRate = r.TaxRate,
                ImageUrl = r.ImageUrl,
                TenantId = tenantId,
            };
            foreach (var item in r.Items)
            {
                bundle.Items.Add(new ProductBundleItem
                {
                    ProductId = item.ProductId,
                    Quantity = item.Quantity <= 0 ? 1 : item.Quantity,
                    TenantId = tenantId,
                });
            }
            _c.ProductBundles.Add(bundle);
            await _c.SaveChangesAsync();
            return (await GetByIdAsync(bundle.Id, tenantId))!;
        }

        public async Task<ProductBundleResponse> UpdateAsync(int id, CreateProductBundleRequest r, int tenantId)
        {
            var bundle = await _c.ProductBundles
                .Include(b => b.Items)
                .FirstOrDefaultAsync(b => b.Id == id && b.TenantId == tenantId)
                ?? throw new KeyNotFoundException("Bundle not found");

            bundle.Name = r.Name;
            bundle.SKU = r.SKU;
            bundle.Barcode = r.Barcode;
            bundle.Description = r.Description;
            bundle.BundlePrice = r.BundlePrice;
            bundle.TaxRate = r.TaxRate;
            bundle.ImageUrl = r.ImageUrl;

            _c.ProductBundleItems.RemoveRange(bundle.Items);
            bundle.Items.Clear();
            foreach (var item in r.Items)
            {
                bundle.Items.Add(new ProductBundleItem
                {
                    ProductId = item.ProductId,
                    Quantity = item.Quantity <= 0 ? 1 : item.Quantity,
                    TenantId = tenantId,
                });
            }
            await _c.SaveChangesAsync();
            return (await GetByIdAsync(bundle.Id, tenantId))!;
        }

        public async Task<bool> DeleteAsync(int id, int tenantId)
        {
            var b = await _c.ProductBundles.FirstOrDefaultAsync(x => x.Id == id && x.TenantId == tenantId);
            if (b == null) return false;
            b.IsDeleted = true;
            await _c.SaveChangesAsync();
            return true;
        }

        private static ProductBundleResponse Map(ProductBundle b)
        {
            var regularTotal = b.Items.Sum(i => (i.Product?.SellingPrice ?? 0) * i.Quantity);
            var availableStock = b.Items.Count == 0
                ? 0
                : b.Items.Min(i => i.Quantity > 0 ? Math.Floor((i.Product?.CurrentStock ?? 0) / i.Quantity) : 0);

            return new ProductBundleResponse
            {
                Id = b.Id,
                Name = b.Name,
                SKU = b.SKU,
                Barcode = b.Barcode,
                Description = b.Description,
                BundlePrice = b.BundlePrice,
                TaxRate = b.TaxRate,
                RegularTotal = regularTotal,
                Savings = Math.Max(0, regularTotal - b.BundlePrice),
                AvailableBundleStock = availableStock,
                IsActive = b.IsActive,
                Items = b.Items.Select(i => new ProductBundleItemResponse
                {
                    Id = i.Id,
                    ProductId = i.ProductId,
                    ProductName = i.Product?.Name ?? string.Empty,
                    SKU = i.Product?.SKU,
                    UnitPrice = i.Product?.SellingPrice ?? 0,
                    CurrentStock = i.Product?.CurrentStock ?? 0,
                    Quantity = i.Quantity,
                }).ToList(),
            };
        }
    }

    // ── 5. BATCH & SERIAL TRACKING SERVICE ────────────────────────────────────
    public class ProductBatchService : IProductBatchService
    {
        private readonly ApplicationDbContext _c;
        public ProductBatchService(ApplicationDbContext c) { _c = c; }

        public async Task<List<ProductBatchResponse>> GetAllAsync(int tenantId, int? productId = null, bool includeEmpty = false)
        {
            var q = _c.ProductBatches
                .Include(b => b.Product)
                .Include(b => b.Branch)
                .Where(b => b.TenantId == tenantId);

            if (productId.HasValue) q = q.Where(b => b.ProductId == productId.Value);
            if (!includeEmpty) q = q.Where(b => b.Quantity > 0);

            var list = await q
                .OrderBy(b => b.ExpiryDate ?? DateTime.MaxValue)
                .ThenBy(b => b.CreatedAt)
                .ToListAsync();

            return list.Select(Map).ToList();
        }

        public async Task<ProductBatchResponse?> GetFefoBatchAsync(int productId, int tenantId)
        {
            var now = DateTime.UtcNow.Date;
            var batch = await _c.ProductBatches
                .Include(b => b.Product)
                .Include(b => b.Branch)
                .Where(b => b.TenantId == tenantId && b.ProductId == productId && b.Quantity > 0 && b.IsActive &&
                            (!b.ExpiryDate.HasValue || b.ExpiryDate.Value.Date >= now))
                .OrderBy(b => b.ExpiryDate ?? DateTime.MaxValue)
                .ThenBy(b => b.CreatedAt)
                .FirstOrDefaultAsync();
            return batch == null ? null : Map(batch);
        }

        public async Task<List<ProductBatchResponse>> GetExpiringSoonAsync(int tenantId, int days = 30)
        {
            var cutoff = DateTime.UtcNow.Date.AddDays(days);
            var list = await _c.ProductBatches
                .Include(b => b.Product)
                .Include(b => b.Branch)
                .Where(b => b.TenantId == tenantId && b.Quantity > 0 && b.ExpiryDate.HasValue && b.ExpiryDate.Value.Date <= cutoff)
                .OrderBy(b => b.ExpiryDate)
                .ToListAsync();
            return list.Select(Map).ToList();
        }

        public async Task<ProductBatchResponse?> LookupBySerialAsync(string serialNumber, int tenantId)
        {
            var batch = await _c.ProductBatches
                .Include(b => b.Product)
                .Include(b => b.Branch)
                .FirstOrDefaultAsync(b => b.TenantId == tenantId && b.SerialNumber == serialNumber);
            return batch == null ? null : Map(batch);
        }

        public async Task<ProductBatchResponse> CreateAsync(CreateProductBatchRequest r, int tenantId)
        {
            var batch = new ProductBatch
            {
                ProductId = r.ProductId,
                BranchId = r.BranchId,
                BatchCode = r.BatchCode,
                SerialNumber = r.SerialNumber,
                ManufactureDate = r.ManufactureDate,
                ExpiryDate = r.ExpiryDate,
                Quantity = r.Quantity,
                InitialQuantity = r.Quantity,
                CostPrice = r.CostPrice,
                SellingPrice = r.SellingPrice,
                Notes = r.Notes,
                TenantId = tenantId,
            };
            _c.ProductBatches.Add(batch);

            // Sync product expiry if earlier or not set
            var product = await _c.Products.FirstOrDefaultAsync(p => p.Id == r.ProductId && p.TenantId == tenantId);
            if (product != null && r.ExpiryDate.HasValue && (!product.ExpiryDate.HasValue || r.ExpiryDate < product.ExpiryDate))
            {
                product.ExpiryDate = r.ExpiryDate;
                product.UpdatedAt = DateTime.UtcNow;
            }

            await _c.SaveChangesAsync();
            var loaded = await _c.ProductBatches.Include(b => b.Product).Include(b => b.Branch).FirstAsync(b => b.Id == batch.Id);
            return Map(loaded);
        }

        public async Task<ProductBatchResponse> UpdateAsync(int id, UpdateProductBatchRequest r, int tenantId)
        {
            var b = await _c.ProductBatches.Include(x => x.Product).Include(x => x.Branch)
                .FirstOrDefaultAsync(x => x.Id == id && x.TenantId == tenantId)
                ?? throw new KeyNotFoundException("Batch not found");

            if (r.Quantity.HasValue) b.Quantity = r.Quantity.Value;
            if (r.CostPrice.HasValue) b.CostPrice = r.CostPrice.Value;
            if (r.SellingPrice.HasValue) b.SellingPrice = r.SellingPrice.Value;
            if (r.ExpiryDate.HasValue) b.ExpiryDate = r.ExpiryDate.Value;
            if (r.Notes != null) b.Notes = r.Notes;
            if (r.IsActive.HasValue) b.IsActive = r.IsActive.Value;

            await _c.SaveChangesAsync();
            return Map(b);
        }

        public async Task<bool> DeleteAsync(int id, int tenantId)
        {
            var b = await _c.ProductBatches.FirstOrDefaultAsync(x => x.Id == id && x.TenantId == tenantId);
            if (b == null) return false;
            b.IsDeleted = true;
            await _c.SaveChangesAsync();
            return true;
        }

        private static ProductBatchResponse Map(ProductBatch b)
        {
            var today = DateTime.UtcNow.Date;
            int? days = b.ExpiryDate.HasValue ? (int)(b.ExpiryDate.Value.Date - today).TotalDays : null;
            return new ProductBatchResponse
            {
                Id = b.Id,
                ProductId = b.ProductId,
                ProductName = b.Product?.Name ?? string.Empty,
                ProductSKU = b.Product?.SKU,
                BranchId = b.BranchId,
                BranchName = b.Branch?.Name,
                BatchCode = b.BatchCode,
                SerialNumber = b.SerialNumber,
                ManufactureDate = b.ManufactureDate,
                ExpiryDate = b.ExpiryDate,
                Quantity = b.Quantity,
                InitialQuantity = b.InitialQuantity,
                CostPrice = b.CostPrice,
                SellingPrice = b.SellingPrice,
                DaysToExpiry = days,
                IsExpired = days.HasValue && days.Value < 0,
                IsActive = b.IsActive,
                Notes = b.Notes,
            };
        }
    }

    // ── 6. MULTI-OUTLET ANALYTICS SERVICE ─────────────────────────────────────
    public class OutletAnalyticsService : IOutletAnalyticsService
    {
        private readonly ApplicationDbContext _c;
        public OutletAnalyticsService(ApplicationDbContext c) { _c = c; }

        public async Task<OutletAnalyticsSummaryResponse> GetSummaryAsync(int tenantId)
        {
            var branches = await _c.Branches.Where(b => b.TenantId == tenantId && b.IsActive).ToListAsync();
            var today = DateTime.UtcNow.Date;
            var monthStart = new DateTime(today.Year, today.Month, 1, 0, 0, 0, DateTimeKind.Utc);

            var invoices = await _c.Invoices
                .Include(i => i.Items)
                .Where(i => i.TenantId == tenantId && i.InvoiceDate >= monthStart && i.Status != InvoiceStatus.Cancelled)
                .ToListAsync();

            var openRegisters = await _c.CashRegisters
                .Where(r => r.TenantId == tenantId && r.Status == CashRegisterStatus.Open)
                .ToListAsync();

            var inventories = await _c.Inventories
                .Where(inv => inv.TenantId == tenantId && inv.ReorderLevel.HasValue && inv.Quantity <= inv.ReorderLevel.Value)
                .ToListAsync();

            var globalLowStock = await _c.Products
                .CountAsync(p => p.TenantId == tenantId && p.MinStockLevel.HasValue && p.CurrentStock <= p.MinStockLevel.Value);

            var metrics = new List<BranchOutletMetric>();
            foreach (var br in branches)
            {
                var brInvoices = invoices.Where(i => i.BranchId == br.Id || (br.IsMainBranch && i.BranchId == null)).ToList();
                var todayInvs = brInvoices.Where(i => i.InvoiceDate.Date == today).ToList();
                var reg = openRegisters.FirstOrDefault(r => r.BranchId == br.Id || (br.IsMainBranch && r.BranchId == null));
                string? cashierName = null;
                if (reg != null)
                    cashierName = await _c.Users.Where(u => u.Id == reg.OpenedByUserId).Select(u => u.FullName).FirstOrDefaultAsync();

                var topProducts = brInvoices
                    .SelectMany(i => i.Items)
                    .GroupBy(it => new { it.ProductId, it.ProductName })
                    .Select(g => new OutletTopProduct
                    {
                        ProductId = g.Key.ProductId,
                        ProductName = g.Key.ProductName,
                        QuantitySold = g.Sum(x => x.Quantity),
                        Revenue = g.Sum(x => x.TotalPrice),
                    })
                    .OrderByDescending(x => x.Revenue)
                    .Take(5)
                    .ToList();

                var brLowStock = inventories.Count(inv => inv.BranchId == br.Id);
                if (br.IsMainBranch && brLowStock == 0) brLowStock = globalLowStock;

                metrics.Add(new BranchOutletMetric
                {
                    BranchId = br.Id,
                    BranchName = br.Name,
                    BranchCode = br.Code,
                    City = br.City,
                    IsMainBranch = br.IsMainBranch,
                    TodaySales = todayInvs.Sum(i => i.TotalAmount),
                    TodayOrders = todayInvs.Count,
                    MonthSales = brInvoices.Sum(i => i.TotalAmount),
                    LowStockCount = brLowStock,
                    HasOpenRegister = reg != null,
                    ActiveCashier = cashierName,
                    RegisterCashBalance = reg != null ? reg.OpeningBalance + reg.TotalCash + reg.TotalCashIn - reg.TotalCashOut : 0,
                    TopProducts = topProducts,
                });
            }

            return new OutletAnalyticsSummaryResponse
            {
                TotalNetworkSalesToday = invoices.Where(i => i.InvoiceDate.Date == today).Sum(i => i.TotalAmount),
                TotalNetworkSalesMonth = invoices.Sum(i => i.TotalAmount),
                TotalOrdersToday = invoices.Count(i => i.InvoiceDate.Date == today),
                ActiveBranches = branches.Count,
                OpenRegistersCount = openRegisters.Count,
                Branches = metrics,
            };
        }
    }

    // ── 7. E-COMMERCE / OMNICHANNEL ORDERS SERVICE ────────────────────────────
    public class OnlineOrderService : IOnlineOrderService
    {
        private readonly ApplicationDbContext _c;
        private readonly IInvoiceService _invoiceService;
        public OnlineOrderService(ApplicationDbContext c, IInvoiceService invoiceService)
        {
            _c = c;
            _invoiceService = invoiceService;
        }

        public async Task<List<OnlineOrderResponse>> GetAllAsync(int tenantId, string? status = null)
        {
            var q = _c.OnlineOrders.Where(o => o.TenantId == tenantId);
            if (!string.IsNullOrWhiteSpace(status))
                q = q.Where(o => o.FulfillmentStatus == status);
            var list = await q.OrderByDescending(o => o.ReceivedAt).ToListAsync();
            return list.Select(Map).ToList();
        }

        public async Task<OnlineOrderResponse> CreateAsync(CreateOnlineOrderRequest r, int tenantId)
        {
            var subtotal = r.Items.Sum(i => i.Quantity * i.UnitPrice);
            var order = new OnlineOrder
            {
                OrderNumber = string.IsNullOrWhiteSpace(r.OrderNumber) ? $"WEB-{DateTime.UtcNow:yyyyMMddHHmmss}" : r.OrderNumber,
                Platform = r.Platform,
                ExternalOrderId = r.ExternalOrderId,
                CustomerName = r.CustomerName,
                CustomerPhone = r.CustomerPhone,
                CustomerEmail = r.CustomerEmail,
                ShippingAddress = r.ShippingAddress,
                ItemsJson = JsonSerializer.Serialize(r.Items),
                Subtotal = subtotal,
                TaxAmount = Math.Round(subtotal * 0.05m, 2),
                ShippingAmount = r.ShippingAmount,
                TotalAmount = subtotal + Math.Round(subtotal * 0.05m, 2) + r.ShippingAmount,
                PaymentStatus = r.PaymentStatus,
                FulfillmentStatus = "Pending",
                BranchId = r.BranchId,
                ReceivedAt = DateTime.UtcNow,
                TenantId = tenantId,
            };
            _c.OnlineOrders.Add(order);
            await _c.SaveChangesAsync();
            return Map(order);
        }

        public async Task<OnlineOrderResponse> FulfillAsync(int orderId, int tenantId)
        {
            var order = await _c.OnlineOrders.FirstOrDefaultAsync(o => o.Id == orderId && o.TenantId == tenantId)
                ?? throw new KeyNotFoundException("Online order not found");
            if (order.FulfillmentStatus == "Fulfilled")
                return Map(order);

            var lines = JsonSerializer.Deserialize<List<OnlineOrderLineDto>>(order.ItemsJson) ?? new();
            var invoiceItems = new List<CreateInvoiceItemRequest>();
            foreach (var line in lines)
            {
                int? pid = line.ProductId;
                if (!pid.HasValue && !string.IsNullOrWhiteSpace(line.SKU))
                {
                    pid = await _c.Products
                        .Where(p => p.TenantId == tenantId && p.SKU == line.SKU)
                        .Select(p => (int?)p.Id)
                        .FirstOrDefaultAsync();
                }
                if (pid.HasValue)
                {
                    invoiceItems.Add(new CreateInvoiceItemRequest
                    {
                        ProductId = pid.Value,
                        Quantity = line.Quantity,
                        UnitPrice = line.UnitPrice,
                    });
                }
            }

            if (invoiceItems.Count > 0)
            {
                var inv = await _invoiceService.CreateInvoiceAsync(new CreateInvoiceRequest
                {
                    PaymentMethod = PaymentMethod.Online,
                    BranchId = order.BranchId,
                    Notes = $"Omni-channel {order.Platform} order {order.OrderNumber} ({order.CustomerName})",
                    Items = invoiceItems,
                }, tenantId);
                order.InvoiceId = inv.Id;
            }

            order.FulfillmentStatus = "Fulfilled";
            await _c.SaveChangesAsync();
            return Map(order);
        }

        public async Task<OnlineOrderResponse> CancelAsync(int orderId, int tenantId)
        {
            var order = await _c.OnlineOrders.FirstOrDefaultAsync(o => o.Id == orderId && o.TenantId == tenantId)
                ?? throw new KeyNotFoundException("Online order not found");
            order.FulfillmentStatus = "Cancelled";
            await _c.SaveChangesAsync();
            return Map(order);
        }

        private static OnlineOrderResponse Map(OnlineOrder o)
        {
            var items = new List<OnlineOrderLineDto>();
            try { items = JsonSerializer.Deserialize<List<OnlineOrderLineDto>>(o.ItemsJson) ?? new(); } catch { }
            return new OnlineOrderResponse
            {
                Id = o.Id,
                OrderNumber = o.OrderNumber,
                Platform = o.Platform,
                ExternalOrderId = o.ExternalOrderId,
                CustomerName = o.CustomerName,
                CustomerPhone = o.CustomerPhone,
                CustomerEmail = o.CustomerEmail,
                ShippingAddress = o.ShippingAddress,
                Items = items,
                Subtotal = o.Subtotal,
                TaxAmount = o.TaxAmount,
                ShippingAmount = o.ShippingAmount,
                TotalAmount = o.TotalAmount,
                PaymentStatus = o.PaymentStatus,
                FulfillmentStatus = o.FulfillmentStatus,
                InvoiceId = o.InvoiceId,
                BranchId = o.BranchId,
                ReceivedAt = o.ReceivedAt,
            };
        }
    }

    // ── 8. MULTI-CURRENCY SERVICE ─────────────────────────────────────────────
    public class CurrencyService : ICurrencyService
    {
        private readonly ApplicationDbContext _c;
        public CurrencyService(ApplicationDbContext c) { _c = c; }

        public async Task<List<CurrencyResponse>> GetAllAsync(int tenantId)
        {
            var existing = await _c.Currencies.Where(c => c.TenantId == tenantId).OrderByDescending(c => c.IsBase).ThenBy(c => c.Code).ToListAsync();
            if (existing.Count == 0)
            {
                var defaults = new[]
                {
                    new Currency { Code = "INR", Name = "Indian Rupee", Symbol = "₹", ExchangeRate = 1.00m, IsBase = true, TenantId = tenantId },
                    new Currency { Code = "USD", Name = "US Dollar", Symbol = "$", ExchangeRate = 0.012m, IsBase = false, TenantId = tenantId },
                    new Currency { Code = "EUR", Name = "Euro", Symbol = "€", ExchangeRate = 0.011m, IsBase = false, TenantId = tenantId },
                    new Currency { Code = "GBP", Name = "British Pound", Symbol = "£", ExchangeRate = 0.0095m, IsBase = false, TenantId = tenantId },
                    new Currency { Code = "AED", Name = "UAE Dirham", Symbol = "د.إ", ExchangeRate = 0.044m, IsBase = false, TenantId = tenantId },
                };
                _c.Currencies.AddRange(defaults);
                await _c.SaveChangesAsync();
                existing = defaults.ToList();
            }
            return existing.Select(Map).ToList();
        }

        public async Task<CurrencyResponse> CreateOrUpdateAsync(CreateCurrencyRequest r, int tenantId)
        {
            var code = r.Code.Trim().ToUpperInvariant();
            var existing = await _c.Currencies.FirstOrDefaultAsync(c => c.TenantId == tenantId && c.Code == code);
            if (existing != null)
            {
                existing.Name = r.Name;
                existing.Symbol = r.Symbol;
                existing.ExchangeRate = r.ExchangeRate;
                existing.LastUpdatedAt = DateTime.UtcNow;
                if (r.IsBase) await ClearOtherBaseAsync(tenantId, existing.Id);
                existing.IsBase = r.IsBase || existing.IsBase;
                await _c.SaveChangesAsync();
                return Map(existing);
            }

            if (r.IsBase) await ClearOtherBaseAsync(tenantId, 0);
            var cur = new Currency
            {
                Code = code,
                Name = r.Name,
                Symbol = r.Symbol,
                ExchangeRate = r.ExchangeRate,
                IsBase = r.IsBase,
                LastUpdatedAt = DateTime.UtcNow,
                TenantId = tenantId,
            };
            _c.Currencies.Add(cur);
            await _c.SaveChangesAsync();
            return Map(cur);
        }

        public async Task<CurrencyResponse> SetBaseAsync(int id, int tenantId)
        {
            var cur = await _c.Currencies.FirstOrDefaultAsync(c => c.Id == id && c.TenantId == tenantId)
                ?? throw new KeyNotFoundException("Currency not found");
            await ClearOtherBaseAsync(tenantId, id);
            cur.IsBase = true;
            cur.ExchangeRate = 1.0m;
            cur.LastUpdatedAt = DateTime.UtcNow;
            await _c.SaveChangesAsync();
            return Map(cur);
        }

        public async Task<bool> DeleteAsync(int id, int tenantId)
        {
            var cur = await _c.Currencies.FirstOrDefaultAsync(c => c.Id == id && c.TenantId == tenantId);
            if (cur == null || cur.IsBase) return false;
            cur.IsDeleted = true;
            await _c.SaveChangesAsync();
            return true;
        }

        private async Task ClearOtherBaseAsync(int tenantId, int keepId)
        {
            var others = await _c.Currencies.Where(c => c.TenantId == tenantId && c.Id != keepId && c.IsBase).ToListAsync();
            foreach (var o in others) o.IsBase = false;
        }

        private static CurrencyResponse Map(Currency c) => new()
        {
            Id = c.Id,
            Code = c.Code,
            Name = c.Name,
            Symbol = c.Symbol,
            ExchangeRate = c.ExchangeRate,
            IsBase = c.IsBase,
            IsActive = c.IsActive,
            LastUpdatedAt = c.LastUpdatedAt,
        };
    }
}
