package com.web.ap_sports.admin;

import com.web.ap_sports.controller.admin.AdminVoucherReportController;
import com.web.ap_sports.dto.response.ApiResponse;
import com.web.ap_sports.dto.response.report.VoucherReportResponse;
import com.web.ap_sports.entity.Coupon;
import com.web.ap_sports.entity.Order;
import com.web.ap_sports.enums.OrderStatus;
import com.web.ap_sports.repository.CouponRepository;
import com.web.ap_sports.repository.OrderRepository;
import com.web.ap_sports.service.admin.impl.AdminVoucherReportServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.ResponseEntity;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("Kiểm thử Thống kê Chương trình Khuyến mãi & Mã giảm giá (Voucher Report)")
class AdminVoucherReportServiceTest {

    @Mock
    private OrderRepository orderRepository;

    @Mock
    private CouponRepository couponRepository;

    private AdminVoucherReportServiceImpl voucherReportService;
    private AdminVoucherReportController voucherReportController;

    private Coupon fixedCoupon;
    private Coupon freeshipCoupon;

    @BeforeEach
    void setUp() {
        voucherReportService = new AdminVoucherReportServiceImpl(orderRepository, couponRepository);
        voucherReportController = new AdminVoucherReportController(voucherReportService);

        fixedCoupon = Coupon.builder()
                .id(1L)
                .code("APS100K")
                .name("Giảm 100K toàn sàn")
                .type(Coupon.CouponType.FIXED)
                .value(new BigDecimal("100000"))
                .categoryScope("ALL")
                .usageLimit(100)
                .usedCount(12)
                .isActive(true)
                .expiresAt(LocalDateTime.now().plusDays(10))
                .build();

        freeshipCoupon = Coupon.builder()
                .id(2L)
                .code("FREESHIP30K")
                .name("Miễn phí vận chuyển tối đa 30K")
                .type(Coupon.CouponType.FREESHIP)
                .value(new BigDecimal("30000"))
                .categoryScope("FREESHIP")
                .usageLimit(50)
                .usedCount(50)
                .isActive(true)
                .expiresAt(LocalDateTime.now().plusDays(5))
                .build();
    }

    @Test
    @DisplayName("Tổng hợp chính xác lượt dùng hợp lệ, tiền giảm, phân bổ ALL/FREESHIP và loại trừ đơn hủy")
    void shouldAggregateVoucherStatsAndExcludeCancelledOrders() {
        Order validFixedOrder1 = Order.builder()
                .id(101L)
                .coupon(fixedCoupon)
                .status(OrderStatus.completed)
                .discountAmount(new BigDecimal("100000"))
                .finalAmount(new BigDecimal("900000"))
                .createdAt(LocalDateTime.of(2026, 12, 1, 10, 0))
                .build();

        Order validFixedOrder2 = Order.builder()
                .id(102L)
                .coupon(fixedCoupon)
                .status(OrderStatus.processing)
                .discountAmount(new BigDecimal("100000"))
                .finalAmount(new BigDecimal("500000"))
                .createdAt(LocalDateTime.of(2026, 12, 2, 14, 0))
                .build();

        Order cancelledFixedOrder = Order.builder()
                .id(103L)
                .coupon(fixedCoupon)
                .status(OrderStatus.cancelled)
                .discountAmount(new BigDecimal("100000"))
                .finalAmount(new BigDecimal("800000"))
                .createdAt(LocalDateTime.of(2026, 12, 2, 16, 0))
                .build();

        Order validFreeshipOrder = Order.builder()
                .id(104L)
                .coupon(freeshipCoupon)
                .status(OrderStatus.delivered)
                .discountAmount(new BigDecimal("30000"))
                .finalAmount(new BigDecimal("420000"))
                .createdAt(LocalDateTime.of(2026, 12, 2, 18, 0))
                .build();

        when(orderRepository.countValidOrdersInRangeForReport(any(), any(), any())).thenReturn(6L);
        when(orderRepository.findOrdersWithCouponForReport(any(), any()))
                .thenReturn(List.of(validFixedOrder1, validFixedOrder2, cancelledFixedOrder, validFreeshipOrder));
        when(couponRepository.findAll()).thenReturn(List.of(fixedCoupon, freeshipCoupon));

        VoucherReportResponse report = voucherReportService.getVoucherReport(null, null, "ALL", "ALL_SCOPES");

        assertEquals(6L, report.getTotalValidOrdersInPeriod());
        assertEquals(3L, report.getTotalOrdersUsingVoucher());
        assertEquals(50.0, report.getVoucherUsageRate());
        assertEquals(new BigDecimal("230000"), report.getTotalDiscountGranted());
        assertEquals(new BigDecimal("1820000"), report.getTotalOrderRevenueWithVoucher());
        assertEquals(1L, report.getActiveVouchersCount());
        assertEquals(2L, report.getTotalConfiguredVouchersCount());
        assertEquals(1L, report.getUsageLimitReachedCount());

        assertEquals(2, report.getTopVouchers().size());
        assertEquals("APS100K", report.getTopVouchers().get(0).getCode());
        assertEquals(2L, report.getTopVouchers().get(0).getUsageCount());
        assertEquals(1L, report.getTopVouchers().get(0).getCompletedCount());
        assertEquals(1L, report.getTopVouchers().get(0).getCancelledOrReturnedCount());

        assertEquals("FREESHIP30K", report.getTopVouchers().get(1).getCode());
        assertEquals(1L, report.getTopVouchers().get(1).getUsageCount());

        VoucherReportResponse.VoucherGroupStatsItem scopeAll = report.getScopeBreakdown().stream()
                .filter(s -> "ALL".equals(s.getKey()))
                .findFirst()
                .orElseThrow();
        assertEquals(2L, scopeAll.getUsageCount());
        assertEquals(new BigDecimal("200000"), scopeAll.getTotalDiscountGranted());

        VoucherReportResponse.VoucherGroupStatsItem scopeFreeship = report.getScopeBreakdown().stream()
                .filter(s -> "FREESHIP".equals(s.getKey()))
                .findFirst()
                .orElseThrow();
        assertEquals(1L, scopeFreeship.getUsageCount());
        assertEquals(new BigDecimal("30000"), scopeFreeship.getTotalDiscountGranted());
        assertEquals(2, report.getTimeSeries().size());
    }

    @Test
    @DisplayName("Lọc riêng theo scope FREESHIP chỉ tính các mã thuộc phạm vi FREESHIP")
    void shouldFilterByScopeFreeshipCorrectly() {
        Order validFixedOrder = Order.builder()
                .id(201L)
                .coupon(fixedCoupon)
                .status(OrderStatus.completed)
                .discountAmount(new BigDecimal("100000"))
                .finalAmount(new BigDecimal("900000"))
                .createdAt(LocalDateTime.of(2026, 12, 3, 9, 0))
                .build();

        Order validFreeshipOrder = Order.builder()
                .id(202L)
                .coupon(freeshipCoupon)
                .status(OrderStatus.completed)
                .discountAmount(new BigDecimal("30000"))
                .finalAmount(new BigDecimal("420000"))
                .createdAt(LocalDateTime.of(2026, 12, 3, 10, 0))
                .build();

        when(orderRepository.countValidOrdersInRangeForReport(any(), any(), any())).thenReturn(4L);
        when(orderRepository.findOrdersWithCouponForReport(any(), any()))
                .thenReturn(List.of(validFixedOrder, validFreeshipOrder));
        when(couponRepository.findAll()).thenReturn(List.of(fixedCoupon, freeshipCoupon));

        ResponseEntity<ApiResponse<VoucherReportResponse>> responseEntity =
                voucherReportController.getVoucherReport("ALL_TIME", null, null, "ALL", "FREESHIP");

        VoucherReportResponse data = responseEntity.getBody().getData();
        assertNotNull(data);
        assertEquals(1L, data.getTotalOrdersUsingVoucher());
        assertEquals(25.0, data.getVoucherUsageRate());
        assertEquals(new BigDecimal("30000"), data.getTotalDiscountGranted());
        assertEquals(1, data.getTopVouchers().size());
        assertEquals("FREESHIP30K", data.getTopVouchers().get(0).getCode());
    }
}
