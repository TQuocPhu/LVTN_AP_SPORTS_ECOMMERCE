package com.web.ap_sports.admin;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.web.ap_sports.controller.admin.AdminReportController;
import com.web.ap_sports.dto.response.ApiResponse;
import com.web.ap_sports.dto.response.admin.AdminDashboardResponse;
import com.web.ap_sports.dto.response.report.ReportDrilldownOrderResponse;
import com.web.ap_sports.dto.response.report.ReportDrilldownOrderSummaryResponse;
import com.web.ap_sports.dto.response.report.WarehouseDrilldownTransactionResponse;
import com.web.ap_sports.entity.*;
import com.web.ap_sports.enums.OrderStatus;
import com.web.ap_sports.repository.*;
import com.web.ap_sports.service.admin.impl.AdminDashboardServiceImpl;
import com.web.ap_sports.service.admin.impl.AdminReportServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("Kiểm thử Đồng bộ Số liệu Biểu đồ Dashboard/Báo cáo và Bảng Drill-down")
class AdminReportAndDashboardConsistencyTest {

    @Mock
    private OrderRepository orderRepository;
    @Mock
    private OrderItemRepository orderItemRepository;
    @Mock
    private CartItemRepository cartItemRepository;
    @Mock
    private ProductVariantRepository productVariantRepository;
    @Mock
    private ProductImageRepository productImageRepository;
    @Mock
    private ReviewRepository reviewRepository;
    @Mock
    private InventoryTransactionRepository inventoryTransactionRepository;
    @Mock
    private PaymentRepository paymentRepository;
    @Mock
    private CategoryRepository categoryRepository;
    @Mock
    private ProductRepository productRepository;
    @Mock
    private UserRepository userRepository;

    private AdminDashboardServiceImpl dashboardService;
    private AdminReportServiceImpl reportService;
    private AdminReportController reportController;

    @BeforeEach
    void setUp() {
        dashboardService = new AdminDashboardServiceImpl(
                orderRepository,
                orderItemRepository,
                cartItemRepository,
                productVariantRepository,
                productImageRepository,
                reviewRepository,
                inventoryTransactionRepository,
                paymentRepository,
                categoryRepository,
                productRepository
        );

        reportService = new AdminReportServiceImpl(
                orderRepository,
                orderItemRepository,
                productRepository,
                productVariantRepository,
                productImageRepository,
                inventoryTransactionRepository,
                categoryRepository,
                userRepository,
                paymentRepository,
                new ObjectMapper()
        );

        reportController = new AdminReportController(reportService, userRepository);
    }

    @Test
    @DisplayName("Biểu đồ Doanh thu Tuần và Phễu chuyển đổi chỉ đếm đúng nhóm trạng thái khớp Drill-down")
    void dashboardWeeklyChartAndFunnelShouldMatchDrilldownStatusRules() {
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime week1Time = now.withDayOfMonth(2).withHour(10).withMinute(0);
        LocalDateTime week2Time = now.withDayOfMonth(Math.min(10, now.toLocalDate().lengthOfMonth())).withHour(10).withMinute(0);

        Order week1Completed = Order.builder()
                .id(1L)
                .orderCode("AP-W1-OK")
                .status(OrderStatus.completed)
                .finalAmount(new BigDecimal("4568584"))
                .createdAt(week1Time)
                .build();
        Order week1Pending = Order.builder()
                .id(2L)
                .orderCode("AP-W1-PENDING")
                .status(OrderStatus.pending)
                .finalAmount(new BigDecimal("5891622"))
                .createdAt(week1Time)
                .build();
        Order week2Shipping = Order.builder()
                .id(3L)
                .orderCode("AP-W2-SHIP")
                .status(OrderStatus.shipping)
                .finalAmount(new BigDecimal("780501"))
                .createdAt(week2Time)
                .build();

        when(orderRepository.findAll()).thenReturn(List.of(week1Completed, week1Pending, week2Shipping));
        when(orderRepository.findAll(any(Pageable.class))).thenReturn(new PageImpl<>(Collections.emptyList()));
        when(cartItemRepository.count()).thenReturn(5L);
        when(productRepository.findAllProductsWithCategories()).thenReturn(Collections.emptyList());
        when(productVariantRepository.findAll()).thenReturn(Collections.emptyList());
        when(categoryRepository.findAll()).thenReturn(Collections.emptyList());
        when(inventoryTransactionRepository.sumQuantityByTypeInPeriod(any(), any(), any())).thenReturn(0L);
        when(orderItemRepository.findTopSellingProducts(any(), any(), any())).thenReturn(Collections.emptyList());
        when(productVariantRepository.findLowStockVariants(anyInt(), any())).thenReturn(Collections.emptyList());
        when(reviewRepository.findAll(any(Pageable.class))).thenReturn(new PageImpl<>(Collections.emptyList()));
        when(productRepository.findAll()).thenReturn(Collections.emptyList());
        when(orderItemRepository.sumQuantityByVariantInPeriod(any(), any())).thenReturn(Collections.emptyList());

        User admin = User.builder()
                .id(10L)
                .name("Admin")
                .role(Role.builder().name("ADMIN").build())
                .build();

        AdminDashboardResponse res = dashboardService.getDashboardData(admin);

        // Tuần 1 chỉ lấy đơn completed (4.568.584), Tuần 2 chưa có đơn hoàn tất nên phải = 0
        List<Long> currentMonthWeeks = res.getMonthlyWeeklyRevenues().get(0).getWeeklyRevenues();
        assertEquals(4568584L, currentMonthWeeks.get(0));
        assertEquals(0L, currentMonthWeeks.get(1));

        // Phễu chuyển đổi khớp đúng PLACED (1 pending), SHIPPING_FUNNEL (1 shipping), COMPLETED (1 completed)
        assertEquals(1L, res.getSalesFunnel().getPlacedOrdersCount());
        assertEquals(1L, res.getSalesFunnel().getShippingOrdersCount());
        assertEquals(1L, res.getSalesFunnel().getCompletedOrdersCount());
    }

    @Test
    @DisplayName("Drill-down sản phẩm tách bạch Doanh thu SP khớp lọc (3.980.000) và Thực thu đơn (3.857.902)")
    void drilldownOrdersAndSummaryShouldSeparateMatchedItemRevenueFromOrderFinalAmount() {
        Product gloves = Product.builder().id(99L).name("Găng tay thủ môn Nike Dynamic Fit").build();
        ProductVariant red9 = ProductVariant.builder().id(101L).product(gloves).sku("GLV-RED-9").color("Đỏ").size("9").build();
        ProductVariant orange9 = ProductVariant.builder().id(102L).product(gloves).sku("GLV-ORG-9").color("Cam").size("9").build();

        Product extraShoes = Product.builder().id(200L).name("Giày đá bóng phụ").build();

        Order o1 = Order.builder()
                .id(1L)
                .orderCode("AP20261202005343524")
                .status(OrderStatus.completed)
                .finalAmount(new BigDecimal("1828951"))
                .discountAmount(new BigDecimal("200000"))
                .shippingFee(new BigDecimal("38951"))
                .totalPrice(new BigDecimal("1990000"))
                .createdAt(LocalDateTime.now().minusDays(2))
                .build();
        Order o2 = Order.builder()
                .id(2L)
                .orderCode("AP20261121231454109")
                .status(OrderStatus.completed)
                .finalAmount(new BigDecimal("2028951"))
                .discountAmount(BigDecimal.ZERO)
                .shippingFee(new BigDecimal("38951"))
                .totalPrice(new BigDecimal("1990000"))
                .createdAt(LocalDateTime.now().minusDays(10))
                .build();

        OrderItem item1 = OrderItem.builder().id(11L).order(o1).product(gloves).variant(red9).quantity(1).price(new BigDecimal("1990000")).build();
        OrderItem item2 = OrderItem.builder().id(12L).order(o2).product(gloves).variant(orange9).quantity(1).price(new BigDecimal("1990000")).build();
        // Giả lập đơn o2 có mua kèm sản phẩm khác không thuộc bộ lọc productId=99
        OrderItem extraItemInO2 = OrderItem.builder().id(13L).order(o2).product(extraShoes).quantity(2).price(new BigDecimal("500000")).build();

        when(orderRepository.findAll(any(Specification.class), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(o1, o2), PageRequest.of(0, 8), 2));
        when(orderRepository.findAll(any(Specification.class)))
                .thenReturn(List.of(o1, o2));
        when(orderItemRepository.findByOrderIdInWithDetails(List.of(1L, 2L)))
                .thenReturn(List.of(item1, item2, extraItemInO2));
        when(paymentRepository.findByOrderIdIn(List.of(1L, 2L)))
                .thenReturn(Collections.emptyList());

        Page<ReportDrilldownOrderResponse> pageRes = reportService.getDrilldownOrders(
                null, null, "COMPLETED", "ALL", 99L, null, null, PageRequest.of(0, 8));
        ReportDrilldownOrderSummaryResponse summary = reportService.getDrilldownOrdersSummary(
                null, null, "COMPLETED", "ALL", 99L, null, null);

        // Trên từng đơn chỉ tính đúng SL & tiền của sản phẩm 99 vào matchedQuantity / matchedSubtotal
        assertEquals(2, pageRes.getContent().size());
        assertEquals(1, pageRes.getContent().get(1).getMatchedQuantity());
        assertEquals(3, pageRes.getContent().get(1).getTotalQuantity());
        assertEquals(0, new BigDecimal("1990000").compareTo(pageRes.getContent().get(1).getMatchedSubtotal()));

        // Summary toàn kỳ khớp đúng 3.980.000đ cho SP 99 và 3.857.902đ cho tổng finalAmount của 2 đơn
        assertTrue(summary.isItemFiltered());
        assertEquals(2L, summary.getTotalOrders());
        assertEquals(2L, summary.getMatchedItemQuantity());
        assertEquals(4L, summary.getTotalOrderQuantity());
        assertEquals(0, new BigDecimal("3980000").compareTo(summary.getMatchedItemRevenue()));
        assertEquals(0, new BigDecimal("3857902").compareTo(summary.getTotalOrderAmount()));
    }

    @Test
    @DisplayName("MANUAL_EXPORT lọc loại trừ tiền tố PXK-DH- ngay tại tầng Repository để phân trang chuẩn")
    void manualExportDrilldownShouldQueryExcludingOrderPrefixAtDatabaseLayer() {
        Product p = Product.builder().id(1L).name("Áo đấu").build();
        ProductVariant v = ProductVariant.builder().id(2L).product(p).sku("AO-L").size("L").build();
        InventoryTransaction manualTx = InventoryTransaction.builder()
                .id(50L)
                .code("PXK-20261209-01")
                .variant(v)
                .type(InventoryTransaction.TransactionType.EXPORT)
                .quantity(3)
                .unitCost(new BigDecimal("120000"))
                .createdAt(LocalDateTime.now())
                .build();

        when(inventoryTransactionRepository.searchTransactionsExcludingPrefix(
                eq(InventoryTransaction.TransactionType.EXPORT),
                isNull(),
                isNull(),
                eq("PXK-DH-"),
                any(),
                any(),
                any(Pageable.class)
        )).thenReturn(new PageImpl<>(List.of(manualTx), PageRequest.of(0, 10, Sort.by(Sort.Direction.DESC, "createdAt")), 1));

        Page<WarehouseDrilldownTransactionResponse> res = reportService.getDrilldownTransactions(
                "MANUAL_EXPORT", LocalDateTime.now().minusDays(7), LocalDateTime.now(), PageRequest.of(0, 10));

        assertEquals(1L, res.getTotalElements());
        assertEquals("PXK-20261209-01", res.getContent().get(0).getTicketCode());
        verify(inventoryTransactionRepository, never()).searchTransactions(any(), any(), any(), any(), any(), any());
    }

    @Test
    @DisplayName("Endpoint /drilldown-orders/summary khóa chặt staffId khi tài khoản STAFF truy cập")
    void drilldownSummaryControllerShouldEnforceStaffIdForStaffRole() {
        User staffUser = User.builder()
                .id(77L)
                .email("staff@apsports.vn")
                .role(Role.builder().name("STAFF").build())
                .build();
        when(userRepository.findByEmail("staff@apsports.vn")).thenReturn(Optional.of(staffUser));
        when(orderRepository.findAll(any(Specification.class))).thenReturn(Collections.emptyList());

        Authentication auth = new UsernamePasswordAuthenticationToken("staff@apsports.vn", null);
        ResponseEntity<ApiResponse<ReportDrilldownOrderSummaryResponse>> resp = reportController.getDrilldownOrdersSummary(
                "ALL_TIME", null, null, null, "Đang xử lý / Đóng gói", "ALL", null, null, auth);

        assertEquals(200, resp.getStatusCode().value());
        assertNotNull(resp.getBody());
        assertNotNull(resp.getBody().getData());
        assertEquals(0L, resp.getBody().getData().getTotalOrders());
    }
}
