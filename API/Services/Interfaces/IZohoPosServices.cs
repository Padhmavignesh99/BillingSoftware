using MasterBilling.API.DTOs.Requests;

namespace MasterBilling.API.Services.Interfaces
{
    public interface IHeldBillService
    {
        Task<List<HeldBillResponse>> GetAllAsync(int tenantId);
        Task<HeldBillResponse?> GetByIdAsync(int id, int tenantId);
        Task<HeldBillResponse> CreateAsync(CreateHeldBillRequest request, int tenantId, string? cashierName);
        Task<bool> DeleteAsync(int id, int tenantId);
    }

    public interface ICashRegisterSessionService
    {
        Task<CashRegisterSessionResponse> OpenAsync(OpenCashRegisterRequest request, int tenantId, int userId);
        Task<CashRegisterSessionResponse> CloseAsync(CloseCashRegisterRequest request, int tenantId, int userId);
        Task<CashRegisterSessionResponse?> GetCurrentAsync(int tenantId, int userId);
        Task<List<CashRegisterSessionResponse>> GetHistoryAsync(int tenantId);
        Task<CashMovementResponse> RecordCashMovementAsync(CashMovementRequest request, int tenantId, int userId, string? userName);
        Task<ZReportResponse> GetZReportAsync(int registerId, int tenantId);
    }

    public interface IOfflineSyncService
    {
        Task<List<OfflineSyncItemResult>> SyncBatchAsync(OfflineSyncBatchRequest request, int tenantId);
    }

    public interface IProductBundleService
    {
        Task<List<ProductBundleResponse>> GetAllAsync(int tenantId);
        Task<ProductBundleResponse?> GetByIdAsync(int id, int tenantId);
        Task<ProductBundleResponse> CreateAsync(CreateProductBundleRequest request, int tenantId);
        Task<ProductBundleResponse> UpdateAsync(int id, CreateProductBundleRequest request, int tenantId);
        Task<bool> DeleteAsync(int id, int tenantId);
    }

    public interface IProductBatchService
    {
        Task<List<ProductBatchResponse>> GetAllAsync(int tenantId, int? productId = null, bool includeEmpty = false);
        Task<ProductBatchResponse?> GetFefoBatchAsync(int productId, int tenantId);
        Task<List<ProductBatchResponse>> GetExpiringSoonAsync(int tenantId, int days = 30);
        Task<ProductBatchResponse?> LookupBySerialAsync(string serialNumber, int tenantId);
        Task<ProductBatchResponse> CreateAsync(CreateProductBatchRequest request, int tenantId);
        Task<ProductBatchResponse> UpdateAsync(int id, UpdateProductBatchRequest request, int tenantId);
        Task<bool> DeleteAsync(int id, int tenantId);
    }

    public interface IOutletAnalyticsService
    {
        Task<OutletAnalyticsSummaryResponse> GetSummaryAsync(int tenantId);
    }

    public interface IOnlineOrderService
    {
        Task<List<OnlineOrderResponse>> GetAllAsync(int tenantId, string? status = null);
        Task<OnlineOrderResponse> CreateAsync(CreateOnlineOrderRequest request, int tenantId);
        Task<OnlineOrderResponse> FulfillAsync(int orderId, int tenantId);
        Task<OnlineOrderResponse> CancelAsync(int orderId, int tenantId);
    }

    public interface ICurrencyService
    {
        Task<List<CurrencyResponse>> GetAllAsync(int tenantId);
        Task<CurrencyResponse> CreateOrUpdateAsync(CreateCurrencyRequest request, int tenantId);
        Task<CurrencyResponse> SetBaseAsync(int id, int tenantId);
        Task<bool> DeleteAsync(int id, int tenantId);
    }
}
