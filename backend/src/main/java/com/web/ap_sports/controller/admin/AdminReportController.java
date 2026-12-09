package com.web.ap_sports.controller.admin;

import com.web.ap_sports.dto.response.ApiResponse;
import com.web.ap_sports.dto.response.customer.UserResponse;
import com.web.ap_sports.dto.response.report.ReportDrilldownOrderResponse;
import com.web.ap_sports.dto.response.report.ReportDrilldownOrderSummaryResponse;
import com.web.ap_sports.dto.response.report.RevenueOverviewReportResponse;
import com.web.ap_sports.dto.response.report.StaffPerformanceReportResponse;
import com.web.ap_sports.dto.response.report.TopMerchandiseReportResponse;
import com.web.ap_sports.dto.response.report.WarehouseDrilldownStockResponse;
import com.web.ap_sports.dto.response.report.WarehouseReportResponse;
import com.web.ap_sports.entity.User;
import com.web.ap_sports.repository.UserRepository;
import com.web.ap_sports.service.admin.AdminReportService;
import com.web.ap_sports.util.ReportDateUtil;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/v1/admin/reports")
@RequiredArgsConstructor
@Slf4j
public class AdminReportController {

    private final AdminReportService adminReportService;
    private final UserRepository userRepository;

    @GetMapping("/overview")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<RevenueOverviewReportResponse>> getRevenueOverview(
            @RequestParam(required = false, defaultValue = "LAST_30_DAYS") String timeRange,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @RequestParam(required = false) Long staffId) {

        LocalDateTime[] range = ReportDateUtil.parseDateRange(timeRange, startDate, endDate);
        log.info("Admin truy vấn báo cáo doanh thu tổng quan: timeRange={}, from={}, to={}, staffId={}",
                timeRange, range[0], range[1], staffId);

        RevenueOverviewReportResponse res = adminReportService.getRevenueOverview(range[0], range[1], staffId);
        return ResponseEntity.ok(ApiResponse.success("Lấy báo cáo doanh thu tổng quan thành công!", res));
    }

    @GetMapping("/staff-performance")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<List<StaffPerformanceReportResponse>>> getStaffPerformance(
            @RequestParam(required = false, defaultValue = "LAST_30_DAYS") String timeRange,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate) {

        LocalDateTime[] range = ReportDateUtil.parseDateRange(timeRange, startDate, endDate);
        log.info("Admin truy vấn hiệu suất nhân viên: timeRange={}, from={}, to={}", timeRange, range[0], range[1]);

        List<StaffPerformanceReportResponse> res = adminReportService.getStaffPerformance(range[0], range[1]);
        return ResponseEntity.ok(ApiResponse.success("Lấy báo cáo hiệu suất nhân viên thành công!", res));
    }

    /**
     * Thống kê Top sản phẩm & Tỷ trọng danh mục (Phân quyền cho cả ADMIN và STAFF tại mục Thống kê Sản phẩm).
     */
    @GetMapping("/top-merchandise")
    @PreAuthorize("hasAnyRole('ADMIN', 'STAFF')")
    public ResponseEntity<ApiResponse<TopMerchandiseReportResponse>> getTopMerchandise(
            @RequestParam(required = false, defaultValue = "LAST_30_DAYS") String timeRange,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @RequestParam(required = false, defaultValue = "10") Integer limit) {

        LocalDateTime[] range = ReportDateUtil.parseDateRange(timeRange, startDate, endDate);
        log.info("Truy vấn top sản phẩm & danh mục: timeRange={}, limit={}", timeRange, limit);

        TopMerchandiseReportResponse res = adminReportService.getTopMerchandise(range[0], range[1], limit);
        return ResponseEntity.ok(ApiResponse.success("Lấy báo cáo sản phẩm & danh mục thành công!", res));
    }

    @GetMapping("/warehouse")
    @PreAuthorize("hasAnyRole('ADMIN', 'WAREHOUSE_MANAGER')")
    public ResponseEntity<ApiResponse<WarehouseReportResponse>> getWarehouseReport(
            @RequestParam(required = false, defaultValue = "LAST_30_DAYS") String timeRange,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate) {

        LocalDateTime[] range = ReportDateUtil.parseDateRange(timeRange, startDate, endDate);
        log.info("Truy vấn báo cáo kho & tồn kho: timeRange={}, from={}, to={}", timeRange, range[0], range[1]);

        WarehouseReportResponse res = adminReportService.getWarehouseReport(range[0], range[1]);
        return ResponseEntity.ok(ApiResponse.success("Lấy báo cáo kho hàng thành công!", res));
    }

    @GetMapping("/staff-list")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<List<UserResponse>>> getStaffDropdownList() {
        List<UserResponse> list = adminReportService.getStaffDropdownList();
        return ResponseEntity.ok(ApiResponse.success("Lấy danh sách nhân viên thành công!", list));
    }

    /**
     * API lấy danh sách đơn hàng chi tiết có phân trang cho Modal khi click nút giao biểu đồ.
     * RBAC:
     * - ADMIN: Xem toàn bộ đơn hàng theo đúng nút giao vừa bấm.
     * - STAFF: Nếu không lọc theo sản phẩm/danh mục (VD: click biểu đồ Phễu hoặc Trạng thái đơn cá nhân trên Dashboard),
     *   hệ thống tự động khóa cứng staffId = chính nhân viên đang đăng nhập để chống xem chéo doanh thu tổng.
     */
    @GetMapping("/drilldown-orders")
    @PreAuthorize("hasAnyRole('ADMIN', 'STAFF') or hasAuthority('MANAGE_VOUCHERS')")
    public ResponseEntity<ApiResponse<Page<ReportDrilldownOrderResponse>>> getDrilldownOrders(
            @RequestParam(required = false, defaultValue = "LAST_30_DAYS") String timeRange,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate specificDate,
            @RequestParam(required = false, defaultValue = "ALL") String statusGroup,
            @RequestParam(required = false, defaultValue = "ALL") String paymentMethod,
            @RequestParam(required = false) Long productId,
            @RequestParam(required = false) Long categoryId,
            @RequestParam(required = false) Long couponId,
            @RequestParam(required = false) String couponScope,
            @RequestParam(required = false) String couponType,
            @RequestParam(required = false, defaultValue = "0") int page,
            @RequestParam(required = false, defaultValue = "10") int size,
            Authentication authentication
    ) {
        LocalDateTime[] range = resolveDrilldownRange(timeRange, startDate, endDate, specificDate);
        Long enforcedStaffId = resolveEnforcedStaffId(authentication, productId, categoryId, couponId, couponScope, couponType);

        Page<ReportDrilldownOrderResponse> res = adminReportService.getDrilldownOrders(
                range[0],
                range[1],
                statusGroup,
                paymentMethod,
                productId,
                categoryId,
                enforcedStaffId,
                couponId,
                couponScope,
                couponType,
                PageRequest.of(Math.max(0, page), Math.max(1, size))
        );
        return ResponseEntity.ok(ApiResponse.success("Lấy bảng chi tiết đơn hàng thành công!", res));
    }

    /**
     * API Tổng hợp số liệu trên TOÀN BỘ tập đơn hàng khớp bộ lọc drill-down (không phân trang),
     * đảm bảo thanh tóm tắt trong Modal khớp 100% với biểu đồ Dashboard & Báo cáo.
     * Bảo mật: Áp dụng cùng @PreAuthorize('ADMIN','STAFF') và ép staffId cho STAFF.
     */
    @GetMapping("/drilldown-orders/summary")
    @PreAuthorize("hasAnyRole('ADMIN', 'STAFF') or hasAuthority('MANAGE_VOUCHERS')")
    public ResponseEntity<ApiResponse<ReportDrilldownOrderSummaryResponse>> getDrilldownOrdersSummary(
            @RequestParam(required = false, defaultValue = "LAST_30_DAYS") String timeRange,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate specificDate,
            @RequestParam(required = false, defaultValue = "ALL") String statusGroup,
            @RequestParam(required = false, defaultValue = "ALL") String paymentMethod,
            @RequestParam(required = false) Long productId,
            @RequestParam(required = false) Long categoryId,
            @RequestParam(required = false) Long couponId,
            @RequestParam(required = false) String couponScope,
            @RequestParam(required = false) String couponType,
            Authentication authentication
    ) {
        LocalDateTime[] range = resolveDrilldownRange(timeRange, startDate, endDate, specificDate);
        Long enforcedStaffId = resolveEnforcedStaffId(authentication, productId, categoryId, couponId, couponScope, couponType);

        ReportDrilldownOrderSummaryResponse summary = adminReportService.getDrilldownOrdersSummary(
                range[0],
                range[1],
                statusGroup,
                paymentMethod,
                productId,
                categoryId,
                enforcedStaffId,
                couponId,
                couponScope,
                couponType
        );
        return ResponseEntity.ok(ApiResponse.success("Lấy tổng hợp bảng chi tiết đơn hàng thành công!", summary));
    }

    /**
     * Overload tương thích ngược phục vụ các lời gọi nội bộ / unit test cũ không truyền tham số lọc voucher.
     */
    public ResponseEntity<ApiResponse<ReportDrilldownOrderSummaryResponse>> getDrilldownOrdersSummary(
            String timeRange,
            LocalDate startDate,
            LocalDate endDate,
            LocalDate specificDate,
            String statusGroup,
            String paymentMethod,
            Long productId,
            Long categoryId,
            Authentication authentication
    ) {
        return getDrilldownOrdersSummary(
                timeRange, startDate, endDate, specificDate,
                statusGroup, paymentMethod, productId, categoryId,
                null, null, null, authentication
        );
    }

    /**
     * Helper dùng chung phân giải khoảng thời gian drill-down.
     */
    private LocalDateTime[] resolveDrilldownRange(String timeRange, LocalDate startDate, LocalDate endDate, LocalDate specificDate) {
        if (specificDate != null) {
            return new LocalDateTime[]{
                    specificDate.atStartOfDay(),
                    specificDate.atTime(23, 59, 59, 999_999_999)
            };
        }
        if ("ALL_TIME".equalsIgnoreCase(timeRange)) {
            return new LocalDateTime[]{null, null};
        }
        return ReportDateUtil.parseDateRange(timeRange, startDate, endDate);
    }

    /**
     * Helper dùng chung khóa staffId khi nhân viên bán hàng (STAFF) truy xuất drill-down không theo SP/Danh mục
     * hoặc không có quyền MANAGE_VOUCHERS khi đối soát mã khuyến mãi.
     */
    private Long resolveEnforcedStaffId(
            Authentication authentication,
            Long productId,
            Long categoryId,
            Long couponId,
            String couponScope,
            String couponType
    ) {
        if (authentication == null) {
            return null;
        }
        boolean hasManageVouchers = authentication.getAuthorities().stream()
                .anyMatch(a -> "MANAGE_VOUCHERS".equals(a.getAuthority()));
        boolean isVoucherDrilldown = couponId != null
                || (couponScope != null && !couponScope.isBlank())
                || (couponType != null && !couponType.isBlank());
        if (hasManageVouchers && isVoucherDrilldown) {
            return null;
        }
        User currentUser = userRepository.findByEmail(authentication.getName()).orElse(null);
        if (currentUser != null && currentUser.getRole() != null
                && "STAFF".equalsIgnoreCase(currentUser.getRole().getName())
                && productId == null && categoryId == null) {
            return currentUser.getId();
        }
        return null;
    }

    /**
     * API lấy bảng chi tiết Biến thể & Tồn kho theo Danh mục hoặc Ngưỡng tồn kho
     * (Phục vụ khi click vào Biểu đồ Tròn Cơ Cấu Danh Mục trên Dashboard cho cả 3 vai trò quản trị).
     */
    @GetMapping("/drilldown-stocks")
    @PreAuthorize("hasAnyRole('ADMIN', 'STAFF', 'WAREHOUSE_MANAGER')")
    public ResponseEntity<ApiResponse<Page<WarehouseDrilldownStockResponse>>> getDrilldownStocks(
            @RequestParam(required = false, defaultValue = "ALL") String stockFilter,
            @RequestParam(required = false) Long categoryId,
            @RequestParam(required = false, defaultValue = "0") int page,
            @RequestParam(required = false, defaultValue = "10") int size
    ) {
        Page<WarehouseDrilldownStockResponse> res = adminReportService.getDrilldownStocks(
                stockFilter,
                categoryId,
                PageRequest.of(Math.max(0, page), Math.max(1, size))
        );
        return ResponseEntity.ok(ApiResponse.success("Lấy bảng chi tiết biến thể tồn kho thành công!", res));
    }

    /**
     * API lấy Bảng Đối Soát Tài Chính & Sổ Cái Dòng Tiền Theo Ngày (COD vs VNPay, Thực thu vs Chờ đối soát vs Hủy/Hoàn).
     * STAFF chỉ được đối soát trên các đơn hàng thuộc phạm vi xử lý của mình.
     */
    @GetMapping("/reconciliation")
    @PreAuthorize("hasAnyRole('ADMIN', 'STAFF')")
    public ResponseEntity<ApiResponse<com.web.ap_sports.dto.response.report.FinancialReconciliationResponse>> getFinancialReconciliation(
            @RequestParam(required = false, defaultValue = "LAST_30_DAYS") String timeRange,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @RequestParam(required = false, defaultValue = "ALL") String paymentMethod,
            Authentication authentication
    ) {
        LocalDateTime[] range = ReportDateUtil.parseDateRange(timeRange, startDate, endDate);
        Long enforcedStaffId = null;
        boolean isAdmin = authentication != null && authentication.getAuthorities().stream()
                .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
        if (!isAdmin && authentication != null) {
            enforcedStaffId = userRepository.findByEmail(authentication.getName())
                    .map(User::getId)
                    .orElse(-1L);
        }

        log.info("Truy vấn sổ cái đối soát tài chính: timeRange={}, paymentMethod={}, enforcedStaffId={}",
                timeRange, paymentMethod, enforcedStaffId);
        com.web.ap_sports.dto.response.report.FinancialReconciliationResponse res =
                adminReportService.getFinancialReconciliation(range[0], range[1], paymentMethod, enforcedStaffId);
        return ResponseEntity.ok(ApiResponse.success("Lấy dữ liệu đối soát tài chính thành công!", res));
    }
}
