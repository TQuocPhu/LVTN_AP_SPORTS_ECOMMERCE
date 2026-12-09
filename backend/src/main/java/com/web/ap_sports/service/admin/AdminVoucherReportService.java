package com.web.ap_sports.service.admin;

import com.web.ap_sports.dto.response.report.VoucherReportResponse;

import java.time.LocalDateTime;

/**
 * Service cung cấp số liệu thống kê chương trình Khuyến mãi & Mã giảm giá (Voucher) cho Admin.
 */
public interface AdminVoucherReportService {

    /**
     * Tổng hợp báo cáo thống kê sử dụng mã giảm giá trong khoảng thời gian,
     * hỗ trợ lọc theo loại voucher (FIXED, PERCENT, FREESHIP) và phạm vi áp dụng (ALL, FREESHIP).
     *
     * @param fromDate mốc thời gian bắt đầu (null nếu toàn thời gian)
     * @param toDate   mốc thời gian kết thúc (null nếu toàn thời gian)
     * @param type     bộ lọc loại voucher (ALL_TYPES / ALL hoặc FIXED / PERCENT / FREESHIP)
     * @param scope    bộ lọc phạm vi (ALL_SCOPES hoặc ALL = Toàn sàn/Sản phẩm hoặc FREESHIP)
     * @return dữ liệu thống kê voucher toàn diện
     */
    VoucherReportResponse getVoucherReport(LocalDateTime fromDate, LocalDateTime toDate, String type, String scope);
}
