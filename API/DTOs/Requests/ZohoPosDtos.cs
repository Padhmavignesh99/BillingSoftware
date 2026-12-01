using MasterBilling.API.Models.Enums;

namespace MasterBilling.API.DTOs.Requests
{
    // ── HELD BILLS ────────────────────────────────────────────────────────────
    public class CreateHeldBillRequest
    {
        public string? BillNumber { get; set; }
        public int? CustomerId { get; set; }
        public string CustomerName { get; set; } = "Walk-in Customer";
        public string? CustomerPhone { get; set; }
        public string ItemsJson { get; set; } = "[]";
        public decimal Subtotal { get; set; }
        public decimal DiscountAmount { get; set; }
        public decimal TaxAmount { get; set; }
        public decimal GrandTotal { get; set; }
        public string? Note { get; set; }
        public int? BranchId { get; set; }
        public string? RegisterId { get; set; }
    }

    public class HeldBillResponse
    {
        public int Id { get; set; }
        public string BillNumber { get; set; } = string.Empty;
        public int? CustomerId { get; set; }
        public string CustomerName { get; set; } = string.Empty;
        public string? CustomerPhone { get; set; }
        public string ItemsJson { get; set; } = "[]";
        public decimal Subtotal { get; set; }
        public decimal DiscountAmount { get; set; }
        public decimal TaxAmount { get; set; }
        public decimal GrandTotal { get; set; }
        public string? Note { get; set; }
        public int? BranchId { get; set; }
        public string? RegisterId { get; set; }
        public string? CashierName { get; set; }
        public DateTime HeldAt { get; set; }
    }

    // ── CASH REGISTER SESSIONS & Z-REPORT ─────────────────────────────────────
    public class CashMovementRequest
    {
        public int RegisterId { get; set; }
        /// <summary>CashIn | CashOut | Drop</summary>
        public string MovementType { get; set; } = "CashIn";
        public decimal Amount { get; set; }
        public string Reason { get; set; } = string.Empty;
    }

    public class CashRegisterSessionResponse
    {
        public int Id { get; set; }
        public string RegisterName { get; set; } = string.Empty;
        public int? BranchId { get; set; }
        public string? BranchName { get; set; }
        public int OpenedByUserId { get; set; }
        public string? OpenedByName { get; set; }
        public int? ClosedByUserId { get; set; }
        public string? ClosedByName { get; set; }
        public decimal OpeningBalance { get; set; }
        public decimal ClosingBalance { get; set; }
        public decimal ExpectedCash { get; set; }
        public decimal Variance { get; set; }
        public decimal TotalSales { get; set; }
        public decimal TotalCash { get; set; }
        public decimal TotalUPI { get; set; }
        public decimal TotalCard { get; set; }
        public decimal TotalOther { get; set; }
        public decimal TotalRefunds { get; set; }
        public decimal TotalCashIn { get; set; }
        public decimal TotalCashOut { get; set; }
        public DateTime OpenedAt { get; set; }
        public DateTime? ClosedAt { get; set; }
        public string Status { get; set; } = "Open";
        public string? Notes { get; set; }
    }

    public class ZReportResponse
    {
        public CashRegisterSessionResponse Session { get; set; } = new();
        public int InvoiceCount { get; set; }
        public int ReturnCount { get; set; }
        public decimal GrossSales { get; set; }
        public decimal TotalDiscounts { get; set; }
        public decimal TotalTax { get; set; }
        public decimal NetSales { get; set; }
        public decimal CashSales { get; set; }
        public decimal CardSales { get; set; }
        public decimal UPISales { get; set; }
        public decimal CreditSales { get; set; }
        public decimal OtherSales { get; set; }
        public decimal TotalReturns { get; set; }
        public decimal TotalCashIn { get; set; }
        public decimal TotalCashOut { get; set; }
        public decimal ExpectedCashInDrawer { get; set; }
        public decimal ActualCashCounted { get; set; }
        public decimal OverShortVariance { get; set; }
        public List<CashMovementResponse> Movements { get; set; } = new();
    }

    public class CashMovementResponse
    {
        public int Id { get; set; }
        public string MovementType { get; set; } = string.Empty;
        public decimal Amount { get; set; }
        public string Reason { get; set; } = string.Empty;
        public string? PerformedByName { get; set; }
        public DateTime OccurredAt { get; set; }
    }

    // ── OFFLINE SYNC ──────────────────────────────────────────────────────────
    public class OfflineSyncBatchRequest
    {
        public List<OfflineTransactionDto> Transactions { get; set; } = new();
    }

    public class OfflineTransactionDto
    {
        public string ClientTransactionId { get; set; } = string.Empty;
        public DateTime CreatedOfflineAt { get; set; }
        public CreateInvoiceRequest Invoice { get; set; } = new();
    }

    public class OfflineSyncItemResult
    {
        public string ClientTransactionId { get; set; } = string.Empty;
        public bool Success { get; set; }
        public bool AlreadySynced { get; set; }
        public int? InvoiceId { get; set; }
        public string? InvoiceNumber { get; set; }
        public string? Error { get; set; }
    }

    // ── PRODUCT BUNDLES ───────────────────────────────────────────────────────
    public class CreateProductBundleRequest
    {
        public string Name { get; set; } = string.Empty;
        public string? SKU { get; set; }
        public string? Barcode { get; set; }
        public string? Description { get; set; }
        public decimal BundlePrice { get; set; }
        public decimal TaxRate { get; set; } = 0;
        public string? ImageUrl { get; set; }
        public List<ProductBundleItemRequest> Items { get; set; } = new();
    }

    public class ProductBundleItemRequest
    {
        public int ProductId { get; set; }
        public decimal Quantity { get; set; } = 1;
    }

    public class ProductBundleResponse
    {
        public int Id { get; set; }
        public string Name { get; set; } = string.Empty;
        public string? SKU { get; set; }
        public string? Barcode { get; set; }
        public string? Description { get; set; }
        public decimal BundlePrice { get; set; }
        public decimal TaxRate { get; set; }
        public decimal RegularTotal { get; set; }
        public decimal Savings { get; set; }
        public decimal AvailableBundleStock { get; set; }
        public bool IsActive { get; set; }
        public List<ProductBundleItemResponse> Items { get; set; } = new();
    }

    public class ProductBundleItemResponse
    {
        public int Id { get; set; }
        public int ProductId { get; set; }
        public string ProductName { get; set; } = string.Empty;
        public string? SKU { get; set; }
        public decimal UnitPrice { get; set; }
        public decimal CurrentStock { get; set; }
        public decimal Quantity { get; set; }
    }

    // ── BATCH & SERIAL TRACKING ───────────────────────────────────────────────
    public class CreateProductBatchRequest
    {
        public int ProductId { get; set; }
        public int? BranchId { get; set; }
        public string BatchCode { get; set; } = string.Empty;
        public string? SerialNumber { get; set; }
        public DateTime? ManufactureDate { get; set; }
        public DateTime? ExpiryDate { get; set; }
        public decimal Quantity { get; set; }
        public decimal CostPrice { get; set; }
        public decimal? SellingPrice { get; set; }
        public string? Notes { get; set; }
    }

    public class UpdateProductBatchRequest
    {
        public decimal? Quantity { get; set; }
        public decimal? CostPrice { get; set; }
        public decimal? SellingPrice { get; set; }
        public DateTime? ExpiryDate { get; set; }
        public string? Notes { get; set; }
        public bool? IsActive { get; set; }
    }

    public class ProductBatchResponse
    {
        public int Id { get; set; }
        public int ProductId { get; set; }
        public string ProductName { get; set; } = string.Empty;
        public string? ProductSKU { get; set; }
        public int? BranchId { get; set; }
        public string? BranchName { get; set; }
        public string BatchCode { get; set; } = string.Empty;
        public string? SerialNumber { get; set; }
        public DateTime? ManufactureDate { get; set; }
        public DateTime? ExpiryDate { get; set; }
        public decimal Quantity { get; set; }
        public decimal InitialQuantity { get; set; }
        public decimal CostPrice { get; set; }
        public decimal? SellingPrice { get; set; }
        public int? DaysToExpiry { get; set; }
        public bool IsExpired { get; set; }
        public bool IsActive { get; set; }
        public string? Notes { get; set; }
    }

    // ── MULTI-OUTLET ANALYTICS ────────────────────────────────────────────────
    public class OutletAnalyticsSummaryResponse
    {
        public decimal TotalNetworkSalesToday { get; set; }
        public decimal TotalNetworkSalesMonth { get; set; }
        public int TotalOrdersToday { get; set; }
        public int ActiveBranches { get; set; }
        public int OpenRegistersCount { get; set; }
        public List<BranchOutletMetric> Branches { get; set; } = new();
    }

    public class BranchOutletMetric
    {
        public int BranchId { get; set; }
        public string BranchName { get; set; } = string.Empty;
        public string? BranchCode { get; set; }
        public string? City { get; set; }
        public bool IsMainBranch { get; set; }
        public decimal TodaySales { get; set; }
        public int TodayOrders { get; set; }
        public decimal MonthSales { get; set; }
        public int LowStockCount { get; set; }
        public bool HasOpenRegister { get; set; }
        public string? ActiveCashier { get; set; }
        public decimal RegisterCashBalance { get; set; }
        public List<OutletTopProduct> TopProducts { get; set; } = new();
    }

    public class OutletTopProduct
    {
        public int ProductId { get; set; }
        public string ProductName { get; set; } = string.Empty;
        public decimal QuantitySold { get; set; }
        public decimal Revenue { get; set; }
    }

    // ── E-COMMERCE / OMNICHANNEL ──────────────────────────────────────────────
    public class CreateOnlineOrderRequest
    {
        public string? OrderNumber { get; set; }
        public string Platform { get; set; } = "Custom";
        public string? ExternalOrderId { get; set; }
        public string CustomerName { get; set; } = string.Empty;
        public string? CustomerPhone { get; set; }
        public string? CustomerEmail { get; set; }
        public string? ShippingAddress { get; set; }
        public decimal ShippingAmount { get; set; } = 0;
        public string PaymentStatus { get; set; } = "Paid";
        public int? BranchId { get; set; }
        public List<OnlineOrderLineDto> Items { get; set; } = new();
    }

    public class OnlineOrderLineDto
    {
        public int? ProductId { get; set; }
        public string ProductName { get; set; } = string.Empty;
        public string? SKU { get; set; }
        public decimal Quantity { get; set; } = 1;
        public decimal UnitPrice { get; set; }
    }

    public class OnlineOrderResponse
    {
        public int Id { get; set; }
        public string OrderNumber { get; set; } = string.Empty;
        public string Platform { get; set; } = string.Empty;
        public string? ExternalOrderId { get; set; }
        public string CustomerName { get; set; } = string.Empty;
        public string? CustomerPhone { get; set; }
        public string? CustomerEmail { get; set; }
        public string? ShippingAddress { get; set; }
        public List<OnlineOrderLineDto> Items { get; set; } = new();
        public decimal Subtotal { get; set; }
        public decimal TaxAmount { get; set; }
        public decimal ShippingAmount { get; set; }
        public decimal TotalAmount { get; set; }
        public string PaymentStatus { get; set; } = string.Empty;
        public string FulfillmentStatus { get; set; } = string.Empty;
        public int? InvoiceId { get; set; }
        public int? BranchId { get; set; }
        public DateTime ReceivedAt { get; set; }
    }

    // ── MULTI-CURRENCY ────────────────────────────────────────────────────────
    public class CreateCurrencyRequest
    {
        public string Code { get; set; } = string.Empty;
        public string Name { get; set; } = string.Empty;
        public string Symbol { get; set; } = string.Empty;
        public decimal ExchangeRate { get; set; } = 1.0m;
        public bool IsBase { get; set; } = false;
    }

    public class CurrencyResponse
    {
        public int Id { get; set; }
        public string Code { get; set; } = string.Empty;
        public string Name { get; set; } = string.Empty;
        public string Symbol { get; set; } = string.Empty;
        public decimal ExchangeRate { get; set; }
        public bool IsBase { get; set; }
        public bool IsActive { get; set; }
        public DateTime LastUpdatedAt { get; set; }
    }
}
