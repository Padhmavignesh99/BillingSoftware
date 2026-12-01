using System.ComponentModel.DataAnnotations;

namespace MasterBilling.API.Models.Entities
{
    /// <summary>
    /// Parked / Held POS bill that a cashier can pause and resume later.
    /// </summary>
    public class HeldBill : TenantEntity
    {
        public string BillNumber { get; set; } = string.Empty;
        public int? CustomerId { get; set; }
        public Customer? Customer { get; set; }
        public string CustomerName { get; set; } = "Walk-in Customer";
        public string? CustomerPhone { get; set; }
        /// <summary>JSON serialized list of held cart line items.</summary>
        public string ItemsJson { get; set; } = "[]";
        public decimal Subtotal { get; set; }
        public decimal DiscountAmount { get; set; }
        public decimal TaxAmount { get; set; }
        public decimal GrandTotal { get; set; }
        public string? Note { get; set; }
        public int? BranchId { get; set; }
        public Branch? Branch { get; set; }
        public string? RegisterId { get; set; }
        public string? CashierName { get; set; }
        public DateTime HeldAt { get; set; } = DateTime.UtcNow;
    }

    /// <summary>
    /// Cash-in / cash-out / safe-drop movements within a cash register session.
    /// </summary>
    public class CashMovement : TenantEntity
    {
        public int CashRegisterId { get; set; }
        public CashRegister? CashRegister { get; set; }
        /// <summary>CashIn | CashOut | Drop</summary>
        public string MovementType { get; set; } = "CashIn";
        public decimal Amount { get; set; }
        public string Reason { get; set; } = string.Empty;
        public int? PerformedByUserId { get; set; }
        public string? PerformedByName { get; set; }
        public DateTime OccurredAt { get; set; } = DateTime.UtcNow;
    }

    /// <summary>
    /// Product Bundle / Combo Pack sold as a single SKU in POS while deducting component stock.
    /// </summary>
    public class ProductBundle : TenantEntity
    {
        public string Name { get; set; } = string.Empty;
        public string? SKU { get; set; }
        public string? Barcode { get; set; }
        public string? Description { get; set; }
        public decimal BundlePrice { get; set; }
        public decimal TaxRate { get; set; } = 0;
        public string? ImageUrl { get; set; }
        public ICollection<ProductBundleItem> Items { get; set; } = new List<ProductBundleItem>();
    }

    public class ProductBundleItem : TenantEntity
    {
        public int ProductBundleId { get; set; }
        public ProductBundle? ProductBundle { get; set; }
        public int ProductId { get; set; }
        public Product? Product { get; set; }
        public decimal Quantity { get; set; } = 1;
    }

    /// <summary>
    /// Batch / Serial number tracking for FEFO (First Expired, First Out) and warranty serials.
    /// </summary>
    public class ProductBatch : TenantEntity
    {
        public int ProductId { get; set; }
        public Product? Product { get; set; }
        public int? BranchId { get; set; }
        public Branch? Branch { get; set; }
        public string BatchCode { get; set; } = string.Empty;
        public string? SerialNumber { get; set; }
        public DateTime? ManufactureDate { get; set; }
        public DateTime? ExpiryDate { get; set; }
        public decimal Quantity { get; set; }
        public decimal InitialQuantity { get; set; }
        public decimal CostPrice { get; set; }
        public decimal? SellingPrice { get; set; }
        public string? Notes { get; set; }
    }

    /// <summary>
    /// Omni-channel / E-Commerce order ingested via webhook or manual sync.
    /// </summary>
    public class OnlineOrder : TenantEntity
    {
        public string OrderNumber { get; set; } = string.Empty;
        /// <summary>Shopify | WooCommerce | ZohoCommerce | Custom</summary>
        public string Platform { get; set; } = "Custom";
        public string? ExternalOrderId { get; set; }
        public string CustomerName { get; set; } = string.Empty;
        public string? CustomerPhone { get; set; }
        public string? CustomerEmail { get; set; }
        public string? ShippingAddress { get; set; }
        /// <summary>JSON array of { productId, productName, sku, quantity, unitPrice }</summary>
        public string ItemsJson { get; set; } = "[]";
        public decimal Subtotal { get; set; }
        public decimal TaxAmount { get; set; }
        public decimal ShippingAmount { get; set; }
        public decimal TotalAmount { get; set; }
        /// <summary>Paid | Pending | Refunded</summary>
        public string PaymentStatus { get; set; } = "Paid";
        /// <summary>Pending | Processing | Fulfilled | Cancelled</summary>
        public string FulfillmentStatus { get; set; } = "Pending";
        public int? InvoiceId { get; set; }
        public int? BranchId { get; set; }
        public DateTime ReceivedAt { get; set; } = DateTime.UtcNow;
    }

    /// <summary>
    /// Multi-currency master table per tenant.
    /// </summary>
    public class Currency : TenantEntity
    {
        [MaxLength(10)]
        public string Code { get; set; } = "INR";
        public string Name { get; set; } = "Indian Rupee";
        [MaxLength(10)]
        public string Symbol { get; set; } = "₹";
        public decimal ExchangeRate { get; set; } = 1.0m;
        public bool IsBase { get; set; } = false;
        public DateTime LastUpdatedAt { get; set; } = DateTime.UtcNow;
    }
}
