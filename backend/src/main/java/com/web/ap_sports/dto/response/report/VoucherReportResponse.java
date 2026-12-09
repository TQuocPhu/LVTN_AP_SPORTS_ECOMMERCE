package com.web.ap_sports.dto.response.report;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/**
 * DTO tổng hợp dữ liệu Thống kê Khuyến mãi & Mã giảm giá (Voucher) cho Admin.
 * Cho phép lọc theo khoảng thời gian, loại mã (FIXED/PERCENT/FREESHIP) và phạm vi áp dụng (ALL/FREESHIP).
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class VoucherReportResponse {

    /**
     * Tổng số đơn hàng hợp lệ toàn hệ thống trong kỳ (loại trừ cancelled, returned, payment_failed)
     * làm mẫu số tính tỷ lệ sử dụng mã giảm giá.
     */
    private long totalValidOrdersInPeriod;

    /**
     * Tổng số đơn hàng hợp lệ có sử dụng voucher khớp bộ lọc trong kỳ.
     */
    private long totalOrdersUsingVoucher;

    /**
     * Tỷ lệ đơn hàng áp dụng mã (%) = totalOrdersUsingVoucher * 100 / totalValidOrdersInPeriod.
     */
    private double voucherUsageRate;

    /**
     * Tổng số tiền đã giảm cho khách hàng nhờ các voucher khớp bộ lọc trong kỳ (từ đơn hợp lệ).
     */
    private BigDecimal totalDiscountGranted;

    /**
     * Tổng doanh thu thực thu (finalAmount) từ các đơn hàng hợp lệ có sử dụng voucher khớp bộ lọc.
     */
    private BigDecimal totalOrderRevenueWithVoucher;

    /**
     * Mức giảm trung bình trên mỗi đơn hàng sử dụng voucher.
     */
    private BigDecimal avgDiscountPerOrder;

    /**
     * Số mã voucher đang khả dụng hiện tại khớp bộ lọc type/scope (active=true, còn lượt & chưa hết hạn).
     */
    private long activeVouchersCount;

    /**
     * Tổng số mã voucher được cấu hình trong hệ thống khớp bộ lọc type/scope.
     */
    private long totalConfiguredVouchersCount;

    /**
     * Số mã voucher đã chạm ngưỡng giới hạn lượt dùng (usageLimit != null && usedCount >= usageLimit).
     */
    private long usageLimitReachedCount;

    /**
     * Phân bổ lượt dùng & tiền giảm theo Loại voucher (FIXED, PERCENT, FREESHIP).
     */
    private List<VoucherGroupStatsItem> typeBreakdown;

    /**
     * Phân bổ lượt dùng & tiền giảm theo Phạm vi áp dụng (ALL = Toàn sàn/Sản phẩm, FREESHIP = Phí vận chuyển).
     */
    private List<VoucherGroupStatsItem> scopeBreakdown;

    /**
     * Chuỗi dữ liệu lượt dùng và tổng tiền giảm theo từng ngày trong kỳ lọc.
     */
    private List<VoucherTimeSeriesPoint> timeSeries;

    /**
     * Bảng xếp hạng các mã giảm giá được dùng nhiều nhất trong kỳ lọc.
     */
    private List<TopVoucherStatsItem> topVouchers;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class VoucherGroupStatsItem {
        private String key;
        private String label;
        private long usageCount;
        private BigDecimal totalDiscountGranted;
        private BigDecimal totalOrderRevenue;
        private double percentage;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class VoucherTimeSeriesPoint {
        private String date;
        private String label;
        private long usageCount;
        private BigDecimal totalDiscountGranted;
        private BigDecimal totalOrderRevenue;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class TopVoucherStatsItem {
        private Long couponId;
        private String code;
        private String name;
        private String type;
        private String categoryScope;
        private BigDecimal value;
        private BigDecimal maxDiscountAmount;
        private long usageCount;
        private long completedCount;
        private long cancelledOrReturnedCount;
        private BigDecimal totalDiscountGranted;
        private BigDecimal totalOrderRevenue;
        private BigDecimal avgDiscountAmount;
        private Integer usageLimit;
        private Integer globalUsedCount;
        private double usagePercentage;
        private boolean isActive;
        private LocalDateTime startsAt;
        private LocalDateTime expiresAt;
    }
}
