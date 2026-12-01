using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MasterBilling.API.DTOs.Common;
using MasterBilling.API.DTOs.Requests;
using MasterBilling.API.Services.Interfaces;

namespace MasterBilling.API.Controllers.Sales
{
    [ApiController]
    [Route("api/held-bills")]
    [Authorize]
    [Tags("Held Bills")]
    public class HeldBillsController : ControllerBase
    {
        private readonly IHeldBillService _svc;
        public HeldBillsController(IHeldBillService svc) { _svc = svc; }
        private int TenantId => int.Parse(User.FindFirst("TenantId")?.Value ?? "0");
        private string? UserName => User.Identity?.Name ?? User.FindFirst("FullName")?.Value;

        [HttpGet]
        public async Task<ActionResult<ApiResponse<List<HeldBillResponse>>>> GetAll()
            => Ok(ApiResponse<List<HeldBillResponse>>.SuccessResponse(await _svc.GetAllAsync(TenantId)));

        [HttpGet("{id:int}")]
        public async Task<ActionResult<ApiResponse<HeldBillResponse>>> GetById(int id)
        {
            var r = await _svc.GetByIdAsync(id, TenantId);
            return r == null ? NotFound(ApiResponse<HeldBillResponse>.FailResponse("Held bill not found"))
                             : Ok(ApiResponse<HeldBillResponse>.SuccessResponse(r));
        }

        [HttpPost]
        public async Task<ActionResult<ApiResponse<HeldBillResponse>>> Create([FromBody] CreateHeldBillRequest req)
            => Ok(ApiResponse<HeldBillResponse>.SuccessResponse(await _svc.CreateAsync(req, TenantId, UserName), "Bill held"));

        [HttpDelete("{id:int}")]
        public async Task<ActionResult<ApiResponse<bool>>> Delete(int id)
            => Ok(ApiResponse<bool>.SuccessResponse(await _svc.DeleteAsync(id, TenantId), "Held bill removed"));
    }

    [ApiController]
    [Route("api/cash-registers")]
    [Authorize]
    [Tags("Cash Register Sessions")]
    public class CashRegisterController : ControllerBase
    {
        private readonly ICashRegisterSessionService _svc;
        public CashRegisterController(ICashRegisterSessionService svc) { _svc = svc; }
        private int TenantId => int.Parse(User.FindFirst("TenantId")?.Value ?? "0");
        private int UserId => int.Parse(User.FindFirst("UserId")?.Value ?? "0");
        private string? UserName => User.Identity?.Name ?? User.FindFirst("FullName")?.Value;

        [HttpGet("current")]
        public async Task<ActionResult<ApiResponse<CashRegisterSessionResponse?>>> GetCurrent()
            => Ok(ApiResponse<CashRegisterSessionResponse?>.SuccessResponse(await _svc.GetCurrentAsync(TenantId, UserId)));

        [HttpGet("history")]
        public async Task<ActionResult<ApiResponse<List<CashRegisterSessionResponse>>>> GetHistory()
            => Ok(ApiResponse<List<CashRegisterSessionResponse>>.SuccessResponse(await _svc.GetHistoryAsync(TenantId)));

        [HttpPost("open")]
        public async Task<ActionResult<ApiResponse<CashRegisterSessionResponse>>> Open([FromBody] OpenCashRegisterRequest req)
            => Ok(ApiResponse<CashRegisterSessionResponse>.SuccessResponse(await _svc.OpenAsync(req, TenantId, UserId), "Register opened"));

        [HttpPost("close")]
        public async Task<ActionResult<ApiResponse<CashRegisterSessionResponse>>> Close([FromBody] CloseCashRegisterRequest req)
            => Ok(ApiResponse<CashRegisterSessionResponse>.SuccessResponse(await _svc.CloseAsync(req, TenantId, UserId), "Register closed"));

        [HttpPost("cash-movement")]
        public async Task<ActionResult<ApiResponse<CashMovementResponse>>> RecordMovement([FromBody] CashMovementRequest req)
            => Ok(ApiResponse<CashMovementResponse>.SuccessResponse(await _svc.RecordCashMovementAsync(req, TenantId, UserId, UserName), "Cash movement recorded"));

        [HttpGet("{id:int}/z-report")]
        public async Task<ActionResult<ApiResponse<ZReportResponse>>> GetZReport(int id)
            => Ok(ApiResponse<ZReportResponse>.SuccessResponse(await _svc.GetZReportAsync(id, TenantId)));
    }

    [ApiController]
    [Route("api/pos/sync-offline")]
    [Authorize]
    [Tags("Offline POS Sync")]
    public class OfflineSyncController : ControllerBase
    {
        private readonly IOfflineSyncService _svc;
        public OfflineSyncController(IOfflineSyncService svc) { _svc = svc; }
        private int TenantId => int.Parse(User.FindFirst("TenantId")?.Value ?? "0");

        [HttpPost]
        public async Task<ActionResult<ApiResponse<List<OfflineSyncItemResult>>>> SyncBatch([FromBody] OfflineSyncBatchRequest req)
            => Ok(ApiResponse<List<OfflineSyncItemResult>>.SuccessResponse(await _svc.SyncBatchAsync(req, TenantId), "Offline sync complete"));
    }
}
