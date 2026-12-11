package com.web.ap_sports.controller.admin;

import com.web.ap_sports.dto.request.admin.CreateProductRequest;
import com.web.ap_sports.dto.request.admin.UpdateProductRequest;
import com.web.ap_sports.dto.request.common.ProductFilterRequest;
import com.web.ap_sports.dto.response.ApiResponse;
import com.web.ap_sports.dto.response.common.ProductDetailResponse;
import com.web.ap_sports.dto.response.common.ProductResponse;
import com.web.ap_sports.dto.response.common.VariantResponse;
import com.web.ap_sports.service.admin.AdminProductService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin/products")
@RequiredArgsConstructor
public class AdminProductController {

    private final AdminProductService adminProductService;

    private static final int MAX_EXPORT_ROWS = 5000;

    /**
     * Xem danh sách sản phẩm: cho phép cả Quản lý kho (chỉ đọc) phục vụ lập phiếu nhập/xuất/kiểm kê kho.
     */
    @GetMapping
    @PreAuthorize("hasAuthority('MANAGE_PRODUCTS') or hasAuthority('MANAGE_INVENTORY') or hasAnyRole('ADMIN', 'STAFF', 'WAREHOUSE_MANAGER')")
    public ResponseEntity<ApiResponse<Page<ProductResponse>>> getProducts(
            @ModelAttribute ProductFilterRequest filterRequest) {
        Page<ProductResponse> page = adminProductService.getProducts(filterRequest);
        return ResponseEntity.ok(ApiResponse.success("Lấy danh sách sản phẩm thành công.", page));
    }

    /**
     * API xuất toàn bộ sản phẩm khớp bộ lọc hiện tại (không phân trang, tối đa 5.000 dòng) phục vụ xuất Excel.
     */
    @GetMapping("/export")
    @PreAuthorize("hasAuthority('MANAGE_PRODUCTS') or hasAuthority('MANAGE_INVENTORY') or hasAnyRole('ADMIN', 'STAFF', 'WAREHOUSE_MANAGER')")
    public ResponseEntity<ApiResponse<java.util.List<ProductResponse>>> exportProducts(
            @ModelAttribute ProductFilterRequest filterRequest) {
        filterRequest.setPage(0);
        filterRequest.setSize(MAX_EXPORT_ROWS);
        java.util.List<ProductResponse> items = adminProductService.getProducts(filterRequest).getContent();
        return ResponseEntity.ok(ApiResponse.success("Xuất danh sách sản phẩm thành công.", items));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('MANAGE_PRODUCTS') or hasAuthority('MANAGE_INVENTORY') or hasAnyRole('ADMIN', 'STAFF', 'WAREHOUSE_MANAGER')")
    public ResponseEntity<ApiResponse<ProductDetailResponse>> getProductById(@PathVariable("id") Long id) {
        ProductDetailResponse product = adminProductService.getProductById(id);
        return ResponseEntity.ok(ApiResponse.success("Lấy chi tiết sản phẩm thành công.", product));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('MANAGE_PRODUCTS') or hasAnyRole('ADMIN', 'STAFF')")
    public ResponseEntity<ApiResponse<ProductDetailResponse>> createProduct(
            Authentication authentication,
            @Valid @RequestBody CreateProductRequest request) {
        String currentUserEmail = (authentication != null) ? authentication.getName() : null;
        ProductDetailResponse created = adminProductService.createProduct(request, currentUserEmail);
        return ResponseEntity.ok(ApiResponse.success("Thêm sản phẩm thành công.", created));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('MANAGE_PRODUCTS') or hasAnyRole('ADMIN', 'STAFF')")
    public ResponseEntity<ApiResponse<ProductDetailResponse>> updateProduct(
            @PathVariable("id") Long id,
            @Valid @RequestBody UpdateProductRequest request) {
        ProductDetailResponse updated = adminProductService.updateProduct(id, request);
        return ResponseEntity.ok(ApiResponse.success("Cập nhật sản phẩm thành công.", updated));
    }

    @PatchMapping("/{id}/toggle-status")
    @PreAuthorize("hasAuthority('MANAGE_PRODUCTS') or hasAnyRole('ADMIN', 'STAFF')")
    public ResponseEntity<ApiResponse<ProductResponse>> toggleProductStatus(@PathVariable("id") Long id) {
        ProductResponse updated = adminProductService.toggleProductStatus(id);
        return ResponseEntity.ok(ApiResponse.success("Cập nhật trạng thái sản phẩm thành công.", updated));
    }

    @PatchMapping("/{productId}/variants/{variantId}/toggle-status")
    @PreAuthorize("hasAuthority('MANAGE_PRODUCTS') or hasAnyRole('ADMIN', 'STAFF')")
    public ResponseEntity<ApiResponse<VariantResponse>> toggleVariantStatus(
            @PathVariable("productId") Long productId,
            @PathVariable("variantId") Long variantId) {
        VariantResponse updated = adminProductService.toggleVariantStatus(productId, variantId);
        return ResponseEntity.ok(ApiResponse.success("Cập nhật trạng thái biến thể thành công.", updated));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('MANAGE_PRODUCTS') or hasAnyRole('ADMIN', 'STAFF')")
    public ResponseEntity<ApiResponse<Void>> deleteProduct(@PathVariable("id") Long id) {
        adminProductService.deleteProduct(id);
        return ResponseEntity.ok(ApiResponse.success("Xóa sản phẩm thành công."));
    }
}
