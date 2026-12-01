using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MasterBilling.API.DTOs.Common;
using MasterBilling.API.DTOs.Requests;
using MasterBilling.API.Services.Interfaces;

namespace MasterBilling.API.Controllers.Business
{
    [ApiController]
    [Route("api/outlets")]
    [Authorize]
    [Tags("Multi-Outlet Analytics")]
    public class OutletAnalyticsController : ControllerBase
    {
        private readonly IOutletAnalyticsService _svc;
        public OutletAnalyticsController(IOutletAnalyticsService svc) { _svc = svc; }
        private int TenantId => int.Parse(User.FindFirst("TenantId")?.Value ?? "0");

        [HttpGet("analytics")]
        public async Task<ActionResult<ApiResponse<OutletAnalyticsSummaryResponse>>> GetAnalytics()
            => Ok(ApiResponse<OutletAnalyticsSummaryResponse>.SuccessResponse(await _svc.GetSummaryAsync(TenantId)));
    }

    [ApiController]
    [Route("api/ecommerce")]
    [Authorize]
    [Tags("E-Commerce & Omni-Channel")]
    public class OnlineOrderController : ControllerBase
    {
        private readonly IOnlineOrderService _svc;
        public OnlineOrderController(IOnlineOrderService svc) { _svc = svc; }
        private int TenantId => int.Parse(User.FindFirst("TenantId")?.Value ?? "0");

        [HttpGet("orders")]
        public async Task<ActionResult<ApiResponse<List<OnlineOrderResponse>>>> GetOrders([FromQuery] string? status = null)
            => Ok(ApiResponse<List<OnlineOrderResponse>>.SuccessResponse(await _svc.GetAllAsync(TenantId, status)));

        [HttpPost("orders")]
        public async Task<ActionResult<ApiResponse<OnlineOrderResponse>>> CreateOrder([FromBody] CreateOnlineOrderRequest req)
            => Ok(ApiResponse<OnlineOrderResponse>.SuccessResponse(await _svc.CreateAsync(req, TenantId), "Order received"));

        [HttpPost("webhook/{platform}")]
        [AllowAnonymous]
        public async Task<ActionResult<ApiResponse<OnlineOrderResponse>>> Webhook(string platform, [FromQuery] int tenantId, [FromBody] CreateOnlineOrderRequest req)
        {
            if (tenantId <= 0) return BadRequest(ApiResponse<OnlineOrderResponse>.FailResponse("tenantId query parameter is required"));
            req.Platform = platform;
            return Ok(ApiResponse<OnlineOrderResponse>.SuccessResponse(await _svc.CreateAsync(req, tenantId), "Webhook ingested"));
        }

        [HttpPost("orders/{id:int}/fulfill")]
        public async Task<ActionResult<ApiResponse<OnlineOrderResponse>>> Fulfill(int id)
            => Ok(ApiResponse<OnlineOrderResponse>.SuccessResponse(await _svc.FulfillAsync(id, TenantId), "Order fulfilled & billed"));

        [HttpPost("orders/{id:int}/cancel")]
        public async Task<ActionResult<ApiResponse<OnlineOrderResponse>>> Cancel(int id)
            => Ok(ApiResponse<OnlineOrderResponse>.SuccessResponse(await _svc.CancelAsync(id, TenantId), "Order cancelled"));
    }

    [ApiController]
    [Route("api/currencies")]
    [Authorize]
    [Tags("Multi-Currency")]
    public class CurrencyController : ControllerBase
    {
        private readonly ICurrencyService _svc;
        public CurrencyController(ICurrencyService svc) { _svc = svc; }
        private int TenantId => int.Parse(User.FindFirst("TenantId")?.Value ?? "0");

        [HttpGet]
        public async Task<ActionResult<ApiResponse<List<CurrencyResponse>>>> GetAll()
            => Ok(ApiResponse<List<CurrencyResponse>>.SuccessResponse(await _svc.GetAllAsync(TenantId)));

        [HttpPost]
        public async Task<ActionResult<ApiResponse<CurrencyResponse>>> CreateOrUpdate([FromBody] CreateCurrencyRequest req)
            => Ok(ApiResponse<CurrencyResponse>.SuccessResponse(await _svc.CreateOrUpdateAsync(req, TenantId), "Currency saved"));

        [HttpPost("{id:int}/set-base")]
        public async Task<ActionResult<ApiResponse<CurrencyResponse>>> SetBase(int id)
            => Ok(ApiResponse<CurrencyResponse>.SuccessResponse(await _svc.SetBaseAsync(id, TenantId), "Base currency updated"));

        [HttpDelete("{id:int}")]
        public async Task<ActionResult<ApiResponse<bool>>> Delete(int id)
            => Ok(ApiResponse<bool>.SuccessResponse(await _svc.DeleteAsync(id, TenantId), "Currency deleted"));
    }
}
