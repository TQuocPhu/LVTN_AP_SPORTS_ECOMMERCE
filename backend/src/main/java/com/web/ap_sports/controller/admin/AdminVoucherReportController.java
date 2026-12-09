package com.web.ap_sports.controller.admin;

import com.web.ap_sports.dto.response.ApiResponse;
import com.web.ap_sports.dto.response.report.VoucherReportResponse;
import com.web.ap_sports.service.admin.AdminVoucherReportService;
import com.web.ap_sports.util.ReportDateUtil;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * Controller cung cấp API Thống Kê Chương Trình Khuyến Mãi & Mã Giảm Giá cho Quản trị viên (ADMIN).
 * Đường dẫn cơ sở: /api/v1/admin/reports/vouchers
 */
@RestController
@RequestMapping("/api/v1/admin/reports/vouchers")
@RequiredArgsConstructor
@PreAuthorize("hasAuthority('MANAGE_VOUCHERS') or hasRole('ADMIN')")
public class AdminVoucherReportController {

    private final AdminVoucherReportService adminVoucherReportService;

    /**
     * Lấy báo cáo thống kê sử dụng mã giảm giá theo khoảng thời gian, loại mã và phạm vi áp dụng.
     */
    @GetMapping
    public ResponseEntity<ApiResponse<VoucherReportResponse>> getVoucherReport(
            @RequestParam(required = false, defaultValue = "LAST_30_DAYS") String timeRange,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @RequestParam(required = false, defaultValue = "ALL") String type,
            @RequestParam(required = false, defaultValue = "ALL_SCOPES") String scope
    ) {
        LocalDateTime[] range = ReportDateUtil.parseDateRange(timeRange, startDate, endDate);
        VoucherReportResponse report = adminVoucherReportService.getVoucherReport(
                range[0],
                range[1],
                type,
                scope
        );
        return ResponseEntity.ok(ApiResponse.success("Lấy báo cáo thống kê mã giảm giá thành công!", report));
    }
}
