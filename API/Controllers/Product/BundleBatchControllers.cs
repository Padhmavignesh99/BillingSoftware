using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MasterBilling.API.DTOs.Common;
using MasterBilling.API.DTOs.Requests;
using MasterBilling.API.Services.Interfaces;

namespace MasterBilling.API.Controllers.Product
{
    [ApiController]
    [Route("api/product-bundles")]
    [Authorize]
    [Tags("Product Bundles")]
    public class ProductBundleController : ControllerBase
    {
        private readonly IProductBundleService _svc;
        public ProductBundleController(IProductBundleService svc) { _svc = svc; }
        private int TenantId => int.Parse(User.FindFirst("TenantId")?.Value ?? "0");

        [HttpGet]
        public async Task<ActionResult<ApiResponse<List<ProductBundleResponse>>>> GetAll()
            => Ok(ApiResponse<List<ProductBundleResponse>>.SuccessResponse(await _svc.GetAllAsync(TenantId)));

        [HttpGet("{id:int}")]
        public async Task<ActionResult<ApiResponse<ProductBundleResponse>>> GetById(int id)
        {
            var r = await _svc.GetByIdAsync(id, TenantId);
            return r == null ? NotFound(ApiResponse<ProductBundleResponse>.FailResponse("Bundle not found"))
                             : Ok(ApiResponse<ProductBundleResponse>.SuccessResponse(r));
        }

        [HttpPost]
        public async Task<ActionResult<ApiResponse<ProductBundleResponse>>> Create([FromBody] CreateProductBundleRequest req)
            => Ok(ApiResponse<ProductBundleResponse>.SuccessResponse(await _svc.CreateAsync(req, TenantId), "Bundle created"));

        [HttpPut("{id:int}")]
        public async Task<ActionResult<ApiResponse<ProductBundleResponse>>> Update(int id, [FromBody] CreateProductBundleRequest req)
            => Ok(ApiResponse<ProductBundleResponse>.SuccessResponse(await _svc.UpdateAsync(id, req, TenantId), "Bundle updated"));

        [HttpDelete("{id:int}")]
        public async Task<ActionResult<ApiResponse<bool>>> Delete(int id)
            => Ok(ApiResponse<bool>.SuccessResponse(await _svc.DeleteAsync(id, TenantId), "Bundle deleted"));
    }

    [ApiController]
    [Route("api/product-batches")]
    [Authorize]
    [Tags("Batch & Serial Tracking")]
    public class ProductBatchController : ControllerBase
    {
        private readonly IProductBatchService _svc;
        public ProductBatchController(IProductBatchService svc) { _svc = svc; }
        private int TenantId => int.Parse(User.FindFirst("TenantId")?.Value ?? "0");

        [HttpGet]
        public async Task<ActionResult<ApiResponse<List<ProductBatchResponse>>>> GetAll([FromQuery] int? productId = null, [FromQuery] bool includeEmpty = false)
            => Ok(ApiResponse<List<ProductBatchResponse>>.SuccessResponse(await _svc.GetAllAsync(TenantId, productId, includeEmpty)));

        [HttpGet("fefo/{productId:int}")]
        public async Task<ActionResult<ApiResponse<ProductBatchResponse?>>> GetFefo(int productId)
            => Ok(ApiResponse<ProductBatchResponse?>.SuccessResponse(await _svc.GetFefoBatchAsync(productId, TenantId)));

        [HttpGet("expiring")]
        public async Task<ActionResult<ApiResponse<List<ProductBatchResponse>>>> GetExpiring([FromQuery] int days = 30)
            => Ok(ApiResponse<List<ProductBatchResponse>>.SuccessResponse(await _svc.GetExpiringSoonAsync(TenantId, days)));

        [HttpGet("serial/{serialNumber}")]
        public async Task<ActionResult<ApiResponse<ProductBatchResponse>>> LookupSerial(string serialNumber)
        {
            var r = await _svc.LookupBySerialAsync(serialNumber, TenantId);
            return r == null ? NotFound(ApiResponse<ProductBatchResponse>.FailResponse("Serial not found"))
                             : Ok(ApiResponse<ProductBatchResponse>.SuccessResponse(r));
        }

        [HttpPost]
        public async Task<ActionResult<ApiResponse<ProductBatchResponse>>> Create([FromBody] CreateProductBatchRequest req)
            => Ok(ApiResponse<ProductBatchResponse>.SuccessResponse(await _svc.CreateAsync(req, TenantId), "Batch created"));

        [HttpPut("{id:int}")]
        public async Task<ActionResult<ApiResponse<ProductBatchResponse>>> Update(int id, [FromBody] UpdateProductBatchRequest req)
            => Ok(ApiResponse<ProductBatchResponse>.SuccessResponse(await _svc.UpdateAsync(id, req, TenantId), "Batch updated"));

        [HttpDelete("{id:int}")]
        public async Task<ActionResult<ApiResponse<bool>>> Delete(int id)
            => Ok(ApiResponse<bool>.SuccessResponse(await _svc.DeleteAsync(id, TenantId), "Batch deleted"));
    }
}
