package com.web.ap_sports.service.admin.impl;

import com.web.ap_sports.dto.response.report.VoucherReportResponse;
import com.web.ap_sports.dto.response.report.VoucherReportResponse.TopVoucherStatsItem;
import com.web.ap_sports.dto.response.report.VoucherReportResponse.VoucherGroupStatsItem;
import com.web.ap_sports.dto.response.report.VoucherReportResponse.VoucherTimeSeriesPoint;
import com.web.ap_sports.entity.Coupon;
import com.web.ap_sports.entity.Order;
import com.web.ap_sports.enums.OrderStatus;
import com.web.ap_sports.repository.CouponRepository;
import com.web.ap_sports.repository.OrderRepository;
import com.web.ap_sports.service.admin.AdminVoucherReportService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

/**
 * Triển khai dịch vụ tổng hợp thống kê hiệu quả Chương trình Khuyến mãi & Mã giảm giá (Voucher).
 * Dữ liệu được đối soát trực tiếp từ các đơn hàng thực tế có gắn coupon_id để đảm bảo
 * khớp tuyệt đối 100% khi Admin bấm drill-down xem danh sách đơn hàng chi tiết.
 */
@Service
@RequiredArgsConstructor
@Slf4j
@Transactional(readOnly = true)
public class AdminVoucherReportServiceImpl implements AdminVoucherReportService {

    private static final List<OrderStatus> EXCLUDED_ORDER_STATUSES = List.of(
            OrderStatus.cancelled,
            OrderStatus.returned,
            OrderStatus.payment_failed
    );

    private static final Set<OrderStatus> COMPLETED_ORDER_STATUSES = EnumSet.of(
            OrderStatus.delivered,
            OrderStatus.completed
    );

    private static final DateTimeFormatter DATE_FORMATTER = DateTimeFormatter.ofPattern("yyyy-MM-dd");
    private static final DateTimeFormatter LABEL_FORMATTER = DateTimeFormatter.ofPattern("dd/MM");

    private final OrderRepository orderRepository;
    private final CouponRepository couponRepository;

    @Override
    public VoucherReportResponse getVoucherReport(LocalDateTime fromDate, LocalDateTime toDate, String type, String scope) {
        String normalizedTypeFilter = normalizeTypeFilter(type);
        String normalizedScopeFilter = normalizeScopeFilter(scope);

        // 1. Đếm tổng số đơn hàng hợp lệ toàn hệ thống trong kỳ để làm mẫu số tính Tỷ lệ áp dụng mã
        long totalValidOrdersInPeriod = orderRepository.countValidOrdersInRangeForReport(
                fromDate,
                toDate,
                EXCLUDED_ORDER_STATUSES
        );

        // 2. Lấy toàn bộ đơn hàng có gắn voucher trong kỳ và toàn bộ cấu hình coupon
        List<Order> ordersWithCoupon = orderRepository.findOrdersWithCouponForReport(fromDate, toDate);
        List<Coupon> allCoupons = couponRepository.findAll();

        // 3. Thống kê trạng thái cấu hình các voucher khớp bộ lọc type / scope hiện tại
        LocalDateTime now = LocalDateTime.now();
        long totalConfiguredCount = 0;
        long activeVouchersCount = 0;
        long usageLimitReachedCount = 0;

        for (Coupon coupon : allCoupons) {
            if (!matchesFilter(coupon, normalizedTypeFilter, normalizedScopeFilter)) {
                continue;
            }
            totalConfiguredCount++;

            Integer limit = coupon.getUsageLimit();
            int used = coupon.getUsedCount() != null ? coupon.getUsedCount() : 0;
            boolean limitReached = limit != null && used >= limit;
            if (limitReached) {
                usageLimitReachedCount++;
            }

            boolean notExpired = coupon.getExpiresAt() == null || !coupon.getExpiresAt().isBefore(now);
            boolean started = coupon.getStartsAt() == null || !coupon.getStartsAt().isAfter(now);
            if (coupon.isActive() && started && notExpired && !limitReached) {
                activeVouchersCount++;
            }
        }

        // 4. Khởi tạo bộ tích lũy cho Biểu đồ Loại, Phạm vi, Chuỗi thời gian và Bảng xếp hạng Top Voucher
        Map<String, GroupAccumulator> typeMap = new LinkedHashMap<>();
        if (normalizedTypeFilter == null) {
            typeMap.put("FIXED", new GroupAccumulator("FIXED", resolveTypeLabel("FIXED")));
            typeMap.put("PERCENT", new GroupAccumulator("PERCENT", resolveTypeLabel("PERCENT")));
            typeMap.put("FREESHIP", new GroupAccumulator("FREESHIP", resolveTypeLabel("FREESHIP")));
        } else {
            typeMap.put(normalizedTypeFilter, new GroupAccumulator(normalizedTypeFilter, resolveTypeLabel(normalizedTypeFilter)));
        }

        Map<String, GroupAccumulator> scopeMap = new LinkedHashMap<>();
        if (normalizedScopeFilter == null) {
            scopeMap.put("ALL", new GroupAccumulator("ALL", resolveScopeLabel("ALL")));
            scopeMap.put("FREESHIP", new GroupAccumulator("FREESHIP", resolveScopeLabel("FREESHIP")));
        } else {
            scopeMap.put(normalizedScopeFilter, new GroupAccumulator(normalizedScopeFilter, resolveScopeLabel(normalizedScopeFilter)));
        }

        Map<String, VoucherTimeSeriesPoint> timeSeriesMap = new TreeMap<>();
        Map<Long, CouponStatsAccumulator> couponStatsMap = new LinkedHashMap<>();

        long totalOrdersUsingVoucher = 0;
        BigDecimal totalDiscountGranted = BigDecimal.ZERO;
        BigDecimal totalOrderRevenueWithVoucher = BigDecimal.ZERO;

        for (Order order : ordersWithCoupon) {
            Coupon coupon = order.getCoupon();
            if (coupon == null || !matchesFilter(coupon, normalizedTypeFilter, normalizedScopeFilter)) {
                continue;
            }

            boolean isExcluded = order.getStatus() != null && EXCLUDED_ORDER_STATUSES.contains(order.getStatus());
            boolean isCompleted = order.getStatus() != null && COMPLETED_ORDER_STATUSES.contains(order.getStatus());

            CouponStatsAccumulator couponAcc = couponStatsMap.computeIfAbsent(
                    coupon.getId(),
                    id -> new CouponStatsAccumulator(coupon)
            );

            if (isExcluded) {
                couponAcc.cancelledOrReturnedCount++;
                continue;
            }

            // Đơn hàng hợp lệ dùng mã
            BigDecimal discount = order.getDiscountAmount() != null ? order.getDiscountAmount() : BigDecimal.ZERO;
            BigDecimal revenue = order.getFinalAmount() != null ? order.getFinalAmount() : BigDecimal.ZERO;

            totalOrdersUsingVoucher++;
            totalDiscountGranted = totalDiscountGranted.add(discount);
            totalOrderRevenueWithVoucher = totalOrderRevenueWithVoucher.add(revenue);

            couponAcc.usageCount++;
            if (isCompleted) {
                couponAcc.completedCount++;
            }
            couponAcc.totalDiscountGranted = couponAcc.totalDiscountGranted.add(discount);
            couponAcc.totalOrderRevenue = couponAcc.totalOrderRevenue.add(revenue);

            String typeKey = resolveCouponTypeKey(coupon);
            typeMap.computeIfAbsent(typeKey, k -> new GroupAccumulator(k, resolveTypeLabel(k)))
                    .add(discount, revenue);

            String scopeKey = resolveCouponScopeKey(coupon);
            scopeMap.computeIfAbsent(scopeKey, k -> new GroupAccumulator(k, resolveScopeLabel(k)))
                    .add(discount, revenue);

            if (order.getCreatedAt() != null) {
                String dateKey = order.getCreatedAt().format(DATE_FORMATTER);
                String dateLabel = order.getCreatedAt().format(LABEL_FORMATTER);
                VoucherTimeSeriesPoint tsPoint = timeSeriesMap.computeIfAbsent(
                        dateKey,
                        k -> VoucherTimeSeriesPoint.builder()
                                .date(dateKey)
                                .label(dateLabel)
                                .usageCount(0)
                                .totalDiscountGranted(BigDecimal.ZERO)
                                .totalOrderRevenue(BigDecimal.ZERO)
                                .build()
                );
                tsPoint.setUsageCount(tsPoint.getUsageCount() + 1);
                tsPoint.setTotalDiscountGranted(tsPoint.getTotalDiscountGranted().add(discount));
                tsPoint.setTotalOrderRevenue(tsPoint.getTotalOrderRevenue().add(revenue));
            }
        }

        // 5. Tính toán chỉ số trung bình & tỷ lệ
        double voucherUsageRate = totalValidOrdersInPeriod > 0
                ? round2((totalOrdersUsingVoucher * 100.0) / totalValidOrdersInPeriod)
                : 0.0;

        BigDecimal avgDiscountPerOrder = totalOrdersUsingVoucher > 0
                ? totalDiscountGranted.divide(BigDecimal.valueOf(totalOrdersUsingVoucher), 0, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;

        final long totalUsageFinal = totalOrdersUsingVoucher;

        List<VoucherGroupStatsItem> typeBreakdown = typeMap.values().stream()
                .map(acc -> acc.toResponse(totalUsageFinal))
                .sorted(Comparator.comparingLong(VoucherGroupStatsItem::getUsageCount).reversed())
                .toList();

        List<VoucherGroupStatsItem> scopeBreakdown = scopeMap.values().stream()
                .map(acc -> acc.toResponse(totalUsageFinal))
                .sorted(Comparator.comparingLong(VoucherGroupStatsItem::getUsageCount).reversed())
                .toList();

        List<TopVoucherStatsItem> topVouchers = couponStatsMap.values().stream()
                .map(acc -> acc.toResponse(totalUsageFinal))
                .sorted(Comparator
                        .comparingLong(TopVoucherStatsItem::getUsageCount).reversed()
                        .thenComparing(TopVoucherStatsItem::getTotalDiscountGranted, Comparator.reverseOrder())
                        .thenComparing(TopVoucherStatsItem::getCode))
                .toList();

        return VoucherReportResponse.builder()
                .totalValidOrdersInPeriod(totalValidOrdersInPeriod)
                .totalOrdersUsingVoucher(totalOrdersUsingVoucher)
                .voucherUsageRate(voucherUsageRate)
                .totalDiscountGranted(totalDiscountGranted)
                .totalOrderRevenueWithVoucher(totalOrderRevenueWithVoucher)
                .avgDiscountPerOrder(avgDiscountPerOrder)
                .activeVouchersCount(activeVouchersCount)
                .totalConfiguredVouchersCount(totalConfiguredCount)
                .usageLimitReachedCount(usageLimitReachedCount)
                .typeBreakdown(typeBreakdown)
                .scopeBreakdown(scopeBreakdown)
                .timeSeries(new ArrayList<>(timeSeriesMap.values()))
                .topVouchers(topVouchers)
                .build();
    }

    private boolean matchesFilter(Coupon coupon, String typeFilter, String scopeFilter) {
        if (coupon == null) {
            return false;
        }
        if (typeFilter != null && !resolveCouponTypeKey(coupon).equalsIgnoreCase(typeFilter)) {
            return false;
        }
        if (scopeFilter != null && !resolveCouponScopeKey(coupon).equalsIgnoreCase(scopeFilter)) {
            return false;
        }
        return true;
    }

    private String normalizeTypeFilter(String type) {
        if (!StringUtils.hasText(type)) {
            return null;
        }
        String upper = type.trim().toUpperCase();
        if ("ALL".equals(upper) || "ALL_TYPES".equals(upper)) {
            return null;
        }
        return upper;
    }

    private String normalizeScopeFilter(String scope) {
        if (!StringUtils.hasText(scope)) {
            return null;
        }
        String upper = scope.trim().toUpperCase();
        if ("ALL_SCOPES".equals(upper)) {
            return null;
        }
        if ("ORDER_ALL".equals(upper) || "PRODUCT".equals(upper) || "GLOBAL".equals(upper)) {
            return "ALL";
        }
        return upper;
    }

    private String resolveCouponTypeKey(Coupon coupon) {
        return coupon.getType() != null ? coupon.getType().name() : "FIXED";
    }

    private String resolveCouponScopeKey(Coupon coupon) {
        return StringUtils.hasText(coupon.getCategoryScope())
                ? coupon.getCategoryScope().trim().toUpperCase()
                : "ALL";
    }

    private String resolveTypeLabel(String typeKey) {
        if ("PERCENT".equalsIgnoreCase(typeKey)) {
            return "Giảm theo %";
        }
        if ("FREESHIP".equalsIgnoreCase(typeKey)) {
            return "Miễn phí vận chuyển";
        }
        if ("FIXED".equalsIgnoreCase(typeKey)) {
            return "Giảm tiền cố định";
        }
        return typeKey;
    }

    private String resolveScopeLabel(String scopeKey) {
        if ("ALL".equalsIgnoreCase(scopeKey)) {
            return "Toàn sàn / Sản phẩm (ALL)";
        }
        if ("FREESHIP".equalsIgnoreCase(scopeKey)) {
            return "Phí vận chuyển (FREESHIP)";
        }
        return scopeKey;
    }

    private static double round2(double value) {
        return Math.round(value * 100.0) / 100.0;
    }

    private static final class GroupAccumulator {
        private final String key;
        private final String label;
        private long usageCount = 0;
        private BigDecimal totalDiscount = BigDecimal.ZERO;
        private BigDecimal totalRevenue = BigDecimal.ZERO;

        private GroupAccumulator(String key, String label) {
            this.key = key;
            this.label = label;
        }

        private void add(BigDecimal discount, BigDecimal revenue) {
            usageCount++;
            totalDiscount = totalDiscount.add(discount);
            totalRevenue = totalRevenue.add(revenue);
        }

        private VoucherGroupStatsItem toResponse(long totalValidUses) {
            double pct = totalValidUses > 0 ? round2((usageCount * 100.0) / totalValidUses) : 0.0;
            return VoucherGroupStatsItem.builder()
                    .key(key)
                    .label(label)
                    .usageCount(usageCount)
                    .totalDiscountGranted(totalDiscount)
                    .totalOrderRevenue(totalRevenue)
                    .percentage(pct)
                    .build();
        }
    }

    private final class CouponStatsAccumulator {
        private final Coupon coupon;
        private long usageCount = 0;
        private long completedCount = 0;
        private long cancelledOrReturnedCount = 0;
        private BigDecimal totalDiscountGranted = BigDecimal.ZERO;
        private BigDecimal totalOrderRevenue = BigDecimal.ZERO;

        private CouponStatsAccumulator(Coupon coupon) {
            this.coupon = coupon;
        }

        private TopVoucherStatsItem toResponse(long totalValidUses) {
            BigDecimal avgDiscount = usageCount > 0
                    ? totalDiscountGranted.divide(BigDecimal.valueOf(usageCount), 0, RoundingMode.HALF_UP)
                    : BigDecimal.ZERO;
            double pct = totalValidUses > 0 ? round2((usageCount * 100.0) / totalValidUses) : 0.0;

            return TopVoucherStatsItem.builder()
                    .couponId(coupon.getId())
                    .code(coupon.getCode())
                    .name(coupon.getName())
                    .type(resolveCouponTypeKey(coupon))
                    .categoryScope(resolveCouponScopeKey(coupon))
                    .value(coupon.getValue() != null ? coupon.getValue() : BigDecimal.ZERO)
                    .maxDiscountAmount(coupon.getMaxDiscountAmount())
                    .usageCount(usageCount)
                    .completedCount(completedCount)
                    .cancelledOrReturnedCount(cancelledOrReturnedCount)
                    .totalDiscountGranted(totalDiscountGranted)
                    .totalOrderRevenue(totalOrderRevenue)
                    .avgDiscountAmount(avgDiscount)
                    .usageLimit(coupon.getUsageLimit())
                    .globalUsedCount(coupon.getUsedCount() != null ? coupon.getUsedCount() : 0)
                    .usagePercentage(pct)
                    .isActive(coupon.isActive())
                    .startsAt(coupon.getStartsAt())
                    .expiresAt(coupon.getExpiresAt())
                    .build();
        }
    }
}
