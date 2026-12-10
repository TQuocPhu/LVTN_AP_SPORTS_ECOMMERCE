package com.web.ap_sports.order;

import com.web.ap_sports.config.VNPayConfig;
import com.web.ap_sports.dto.request.admin.UpdateOrderStatusRequest;
import com.web.ap_sports.dto.response.admin.AdminOrderDetailResponse;
import com.web.ap_sports.dto.response.customer.OrderResponse;
import com.web.ap_sports.entity.Order;
import com.web.ap_sports.entity.OrderStatusHistory;
import com.web.ap_sports.entity.Role;
import com.web.ap_sports.entity.User;
import com.web.ap_sports.enums.OrderStatus;
import com.web.ap_sports.exception.AppException;
import com.web.ap_sports.repository.*;
import com.web.ap_sports.service.admin.impl.AdminOrderServiceImpl;
import com.web.ap_sports.service.common.EmailService;
import com.web.ap_sports.service.common.GhnService;
import com.web.ap_sports.service.common.InventoryAlertService;
import com.web.ap_sports.service.common.OrderInventoryService;
import com.web.ap_sports.service.common.OrderRealtimePublisher;
import com.web.ap_sports.service.common.VNPayService;
import com.web.ap_sports.service.common.geocoding.GeocodingCascadeService;
import com.web.ap_sports.service.customer.ShippingAddressService;
import com.web.ap_sports.service.customer.impl.CustomerOrderServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Collections;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

/**
 * Bộ Unit Test kiểm tra điều kiện trả hàng trong hạn 7 ngày kể từ khi giao hàng (deliveredAt),
 * bao gồm: gán deliveredAt khi Shipper xác nhận đã giao, cho phép cả delivered/completed trong 7 ngày,
 * chặn quá 7 ngày, fallback lịch sử đơn cũ, bắt buộc lý do hợp lệ và chống IDOR.
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("Kiểm Tra Điều Kiện Trả Hàng 7 Ngày & Lưu Thời Điểm Giao Hàng")
class CustomerOrderReturnWindowTest {

    @Mock private OrderRepository orderRepository;
    @Mock private OrderItemRepository orderItemRepository;
    @Mock private ReviewRepository reviewRepository;
    @Mock private PaymentRepository paymentRepository;
    @Mock private OrderStatusHistoryRepository orderStatusHistoryRepository;
    @Mock private UserRepository userRepository;
    @Mock private ShippingAddressRepository shippingAddressRepository;
    @Mock private CartItemRepository cartItemRepository;
    @Mock private CouponRepository couponRepository;
    @Mock private ProductRepository productRepository;
    @Mock private ProductVariantRepository productVariantRepository;
    @Mock private ProductImageRepository productImageRepository;
    @Mock private VNPayService vnPayService;
    @Mock private EmailService emailService;
    @Mock private ShippingAddressService shippingAddressService;
    @Mock private GeocodingCascadeService geocodingCascadeService;
    @Mock private DeliveryReviewRepository deliveryReviewRepository;
    @Mock private OrderRealtimePublisher orderRealtimePublisher;
    @Mock private ApplicationEventPublisher eventPublisher;
    @Mock private InventoryAlertService inventoryAlertService;
    @Mock private OrderInventoryService orderInventoryService;
    @Mock private VNPayConfig vnPayConfig;
    @Mock private GhnService ghnService;

    private CustomerOrderServiceImpl customerOrderService;
    private AdminOrderServiceImpl adminOrderService;
    private User customerUser;
    private User shipperUser;

    @BeforeEach
    void setUp() {
        customerOrderService = new CustomerOrderServiceImpl(
                orderRepository,
                orderItemRepository,
                reviewRepository,
                paymentRepository,
                orderStatusHistoryRepository,
                userRepository,
                shippingAddressRepository,
                cartItemRepository,
                couponRepository,
                productRepository,
                productVariantRepository,
                productImageRepository,
                vnPayService,
                emailService,
                shippingAddressService,
                geocodingCascadeService,
                deliveryReviewRepository,
                orderRealtimePublisher,
                eventPublisher,
                inventoryAlertService,
                orderInventoryService,
                vnPayConfig,
                ghnService
        );

        adminOrderService = new AdminOrderServiceImpl(
                orderRepository,
                orderItemRepository,
                orderStatusHistoryRepository,
                paymentRepository,
                productRepository,
                productVariantRepository,
                productImageRepository,
                orderRealtimePublisher,
                userRepository,
                couponRepository,
                emailService,
                vnPayService,
                eventPublisher,
                inventoryAlertService,
                orderInventoryService
        );

        customerUser = User.builder()
                .id(100L)
                .name("Khách Test")
                .email("khach@apsports.vn")
                .role(Role.builder().name("CUSTOMER").build())
                .build();

        shipperUser = User.builder()
                .id(200L)
                .name("Shipper GHN")
                .email("shipper@apsports.vn")
                .role(Role.builder().name("GHN_SHIPPER").build())
                .build();
    }

    @Test
    @DisplayName("Shipper xác nhận Đã giao (delivered) -> Tự động lưu thời điểm deliveredAt lên đơn hàng")
    void updateOrderStatus_ToDeliveredByShipper_StampsDeliveredAt() {
        Order shippingOrder = Order.builder()
                .id(501L)
                .orderCode("AP20261210001")
                .user(customerUser)
                .assignedShipper(shipperUser)
                .status(OrderStatus.shipping)
                .totalPrice(new BigDecimal("500000"))
                .finalAmount(new BigDecimal("500000"))
                .build();

        when(userRepository.findByEmail("shipper@apsports.vn")).thenReturn(Optional.of(shipperUser));
        when(orderRepository.findByIdForUpdate(501L)).thenReturn(Optional.of(shippingOrder));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        when(paymentRepository.findByOrderId(501L)).thenReturn(Optional.empty());
        when(orderItemRepository.findByOrderId(501L)).thenReturn(Collections.emptyList());
        when(orderStatusHistoryRepository.findByOrderIdOrderByCreatedAtDesc(501L)).thenReturn(Collections.emptyList());

        UpdateOrderStatusRequest req = new UpdateOrderStatusRequest();
        req.setStatus("delivered");
        req.setNote("Giao tận tay khách");

        AdminOrderDetailResponse detail = adminOrderService.updateOrderStatus(501L, req, "shipper@apsports.vn");

        assertEquals("delivered", detail.getStatus());
        assertNotNull(shippingOrder.getDeliveredAt(), "Phải lưu deliveredAt ngay khi shipper bấm đã giao");
        assertNotNull(detail.getDeliveredAt());
    }

    @Test
    @DisplayName("Cho phép trả hàng với đơn completed nếu còn trong hạn 7 ngày kể từ deliveredAt")
    void returnMyOrder_CompletedWithinSevenDays_Succeeds() {
        Order completedOrder = Order.builder()
                .id(502L)
                .orderCode("AP20261210002")
                .user(customerUser)
                .status(OrderStatus.completed)
                .deliveredAt(LocalDateTime.now().minusDays(3))
                .updatedAt(LocalDateTime.now().minusDays(1))
                .totalPrice(new BigDecimal("990000"))
                .finalAmount(new BigDecimal("990000"))
                .build();

        when(userRepository.findByEmail("khach@apsports.vn")).thenReturn(Optional.of(customerUser));
        when(orderRepository.findByOrderCodeAndUserIdForUpdate("AP20261210002", 100L))
                .thenReturn(Optional.of(completedOrder));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        when(orderItemRepository.findByOrderId(502L)).thenReturn(Collections.emptyList());
        when(paymentRepository.findByOrderId(502L)).thenReturn(Optional.empty());

        OrderResponse res = customerOrderService.returnMyOrder(
                "khach@apsports.vn",
                "AP20261210002",
                "Giày bị chật mũi, cần đổi trả"
        );

        assertEquals("returned", res.getStatus());
        assertFalse(Boolean.TRUE.equals(res.getReturnEligible()));
    }

    @Test
    @DisplayName("Chặn yêu cầu trả hàng khi đã quá 7 ngày kể từ lúc giao hàng")
    void returnMyOrder_AfterSevenDays_ThrowsBadRequest() {
        Order expiredOrder = Order.builder()
                .id(503L)
                .orderCode("AP20261210003")
                .user(customerUser)
                .status(OrderStatus.completed)
                .deliveredAt(LocalDateTime.now().minusDays(7).minusHours(1))
                .totalPrice(new BigDecimal("700000"))
                .finalAmount(new BigDecimal("700000"))
                .build();

        when(userRepository.findByEmail("khach@apsports.vn")).thenReturn(Optional.of(customerUser));
        when(orderRepository.findByOrderCodeAndUserIdForUpdate("AP20261210003", 100L))
                .thenReturn(Optional.of(expiredOrder));

        AppException ex = assertThrows(AppException.class, () -> customerOrderService.returnMyOrder(
                "khach@apsports.vn",
                "AP20261210003",
                "Quá hạn nhưng vẫn thử gửi"
        ));

        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
        assertTrue(ex.getMessage().contains("7 ngày"));
    }

    @Test
    @DisplayName("Đơn cũ chưa có cột deliveredAt sẽ đối chiếu mốc delivered từ OrderStatusHistory")
    void returnMyOrder_LegacyOrderWithoutDeliveredAt_FallsBackToStatusHistory() {
        Order legacyOrder = Order.builder()
                .id(504L)
                .orderCode("AP20261210004")
                .user(customerUser)
                .status(OrderStatus.completed)
                .deliveredAt(null)
                .updatedAt(LocalDateTime.now()) // Khách mới bấm complete hôm nay nhưng giao từ 9 ngày trước
                .build();

        OrderStatusHistory deliveredLog = OrderStatusHistory.builder()
                .order(legacyOrder)
                .status("delivered")
                .createdAt(LocalDateTime.now().minusDays(9))
                .build();

        when(userRepository.findByEmail("khach@apsports.vn")).thenReturn(Optional.of(customerUser));
        when(orderRepository.findByOrderCodeAndUserIdForUpdate("AP20261210004", 100L))
                .thenReturn(Optional.of(legacyOrder));
        when(orderStatusHistoryRepository.findFirstByOrderIdAndStatusOrderByCreatedAtDesc(504L, "delivered"))
                .thenReturn(Optional.of(deliveredLog));

        AppException ex = assertThrows(AppException.class, () -> customerOrderService.returnMyOrder(
                "khach@apsports.vn",
                "AP20261210004",
                "Sản phẩm bị lỗi đường may"
        ));

        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
        assertTrue(ex.getMessage().contains("7 ngày"));
    }

    @Test
    @DisplayName("Bắt buộc nhập lý do trả hàng hợp lệ tối thiểu 5 ký tự")
    void returnMyOrder_BlankOrShortReason_ThrowsBadRequest() {
        Order deliveredOrder = Order.builder()
                .id(505L)
                .orderCode("AP20261210005")
                .user(customerUser)
                .status(OrderStatus.delivered)
                .deliveredAt(LocalDateTime.now().minusHours(5))
                .build();

        when(userRepository.findByEmail("khach@apsports.vn")).thenReturn(Optional.of(customerUser));
        when(orderRepository.findByOrderCodeAndUserIdForUpdate("AP20261210005", 100L))
                .thenReturn(Optional.of(deliveredOrder));

        AppException exBlank = assertThrows(AppException.class, () -> customerOrderService.returnMyOrder(
                "khach@apsports.vn",
                "AP20261210005",
                "  abc "
        ));
        assertEquals(HttpStatus.BAD_REQUEST, exBlank.getStatus());
    }

    @Test
    @DisplayName("Chặn người dùng khác gửi yêu cầu trả hàng hộ (Chống IDOR)")
    void returnMyOrder_AnotherUsersOrder_ThrowsNotFound() {
        when(userRepository.findByEmail("khach@apsports.vn")).thenReturn(Optional.of(customerUser));
        when(orderRepository.findByOrderCodeAndUserIdForUpdate("AP_OTHER", 100L))
                .thenReturn(Optional.empty());

        AppException ex = assertThrows(AppException.class, () -> customerOrderService.returnMyOrder(
                "khach@apsports.vn",
                "AP_OTHER",
                "Lý do hợp lệ trên 5 ký tự"
        ));
        assertEquals(HttpStatus.NOT_FOUND, ex.getStatus());
    }
}
