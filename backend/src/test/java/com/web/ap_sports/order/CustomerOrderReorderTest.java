package com.web.ap_sports.order;

import com.web.ap_sports.config.VNPayConfig;
import com.web.ap_sports.dto.response.customer.ReorderResponse;
import com.web.ap_sports.entity.*;
import com.web.ap_sports.enums.OrderStatus;
import com.web.ap_sports.enums.ProductVariantStatus;
import com.web.ap_sports.exception.AppException;
import com.web.ap_sports.repository.*;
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
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/**
 * Bộ Unit Test kiểm tra tính năng Mua Lại Đơn Hàng (Reorder) qua đủ lớp bảo mật & tồn kho.
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("Mua Lại Đơn Hàng (Reorder) Unit Tests")
class CustomerOrderReorderTest {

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
    private User customerUser;
    private Product productInStock;
    private ProductVariant activeVariant;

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

        customerUser = User.builder()
                .id(101L)
                .email("khachhang@apsports.vn")
                .name("Khách Hàng Test")
                .build();

        productInStock = Product.builder()
                .id(10L)
                .name("Giày Bóng Đá Nike Mercurial")
                .slug("giay-bong-da-nike-mercurial")
                .price(new BigDecimal("1850000"))
                .stock(10)
                .status("in_stock")
                .build();

        activeVariant = ProductVariant.builder()
                .id(100L)
                .product(productInStock)
                .sku("NIKE-41-RED")
                .color("Đỏ")
                .size("41")
                .stockQuantity(8)
                .status(ProductVariantStatus.ACTIVE)
                .build();
    }

    @Test
    @DisplayName("Mua lại thành công đơn hoàn tất còn đủ hàng và tick chọn sẵn trong giỏ")
    void reorderMyOrder_SuccessWhenStockSufficient() {
        Order completedOrder = Order.builder()
                .id(500L)
                .orderCode("AP20261209001")
                .user(customerUser)
                .status(OrderStatus.completed)
                .build();

        OrderItem orderItem = OrderItem.builder()
                .id(1L)
                .order(completedOrder)
                .product(productInStock)
                .variant(activeVariant)
                .quantity(2)
                .price(new BigDecimal("1850000"))
                .build();

        when(userRepository.findByEmail(customerUser.getEmail())).thenReturn(Optional.of(customerUser));
        when(orderRepository.findByOrderCodeAndUserId("AP20261209001", customerUser.getId()))
                .thenReturn(Optional.of(completedOrder));
        when(orderItemRepository.findByOrderId(500L)).thenReturn(List.of(orderItem));
        when(productRepository.findById(10L)).thenReturn(Optional.of(productInStock));
        when(productVariantRepository.findById(100L)).thenReturn(Optional.of(activeVariant));
        when(cartItemRepository.findByUserIdAndProductIdAndVariantId(101L, 10L, 100L))
                .thenReturn(Optional.empty());
        when(cartItemRepository.save(any(CartItem.class))).thenAnswer(inv -> inv.getArgument(0));

        ReorderResponse response = customerOrderService.reorderMyOrder(customerUser.getEmail(), "AP20261209001");

        assertEquals("AP20261209001", response.getOrderCode());
        assertEquals(1, response.getAddedCount());
        assertEquals(1, response.getAddedItems().size());
        assertTrue(response.getAddedItems().get(0).contains("x2"));
        assertTrue(response.getSkippedItems().isEmpty());
        assertTrue(response.getAdjustedItems().isEmpty());

        ArgumentCaptor<CartItem> cartCaptor = ArgumentCaptor.forClass(CartItem.class);
        verify(cartItemRepository).save(cartCaptor.capture());
        assertEquals(2, cartCaptor.getValue().getQuantity());
        assertTrue(Boolean.TRUE.equals(cartCaptor.getValue().getIsSelected()));
    }

    @Test
    @DisplayName("Cộng dồn giỏ hàng hiện có và tự điều chỉnh giảm theo tồn kho thực tế")
    void reorderMyOrder_AdjustsQuantityWhenInventoryLimited() {
        activeVariant.setStockQuantity(4);

        Order cancelledOrder = Order.builder()
                .id(501L)
                .orderCode("AP20261209002")
                .user(customerUser)
                .status(OrderStatus.cancelled)
                .build();

        OrderItem orderItem = OrderItem.builder()
                .id(2L)
                .order(cancelledOrder)
                .product(productInStock)
                .variant(activeVariant)
                .quantity(3)
                .build();

        CartItem existingCartItem = CartItem.builder()
                .id(88L)
                .user(customerUser)
                .product(productInStock)
                .variant(activeVariant)
                .quantity(2)
                .isSelected(false)
                .build();

        when(userRepository.findByEmail(customerUser.getEmail())).thenReturn(Optional.of(customerUser));
        when(orderRepository.findByOrderCodeAndUserId("AP20261209002", customerUser.getId()))
                .thenReturn(Optional.of(cancelledOrder));
        when(orderItemRepository.findByOrderId(501L)).thenReturn(List.of(orderItem));
        when(productRepository.findById(10L)).thenReturn(Optional.of(productInStock));
        when(productVariantRepository.findById(100L)).thenReturn(Optional.of(activeVariant));
        when(cartItemRepository.findByUserIdAndProductIdAndVariantId(101L, 10L, 100L))
                .thenReturn(Optional.of(existingCartItem));
        when(cartItemRepository.save(any(CartItem.class))).thenAnswer(inv -> inv.getArgument(0));

        ReorderResponse response = customerOrderService.reorderMyOrder(customerUser.getEmail(), "AP20261209002");

        // Tồn kho 4, trong giỏ đã có 2 -> chỉ được cộng thêm tối đa 2/3
        assertEquals(1, response.getAddedCount());
        assertEquals(1, response.getAdjustedItems().size());
        assertTrue(response.getAdjustedItems().get(0).contains("2/3"));
        assertEquals(4, existingCartItem.getQuantity());
        assertTrue(Boolean.TRUE.equals(existingCartItem.getIsSelected()));
    }

    @Test
    @DisplayName("Bỏ qua sản phẩm ngừng kinh doanh và biến thể hết hàng khi mua lại")
    void reorderMyOrder_SkipsDiscontinuedAndOutOfStockItems() {
        Product discontinuedProduct = Product.builder()
                .id(20L)
                .name("Áo Đấu Cũ")
                .status("discontinued")
                .stock(5)
                .build();

        ProductVariant emptyVariant = ProductVariant.builder()
                .id(200L)
                .product(productInStock)
                .sku("NIKE-42-BLUE")
                .color("Xanh")
                .size("42")
                .stockQuantity(0)
                .status(ProductVariantStatus.ACTIVE)
                .build();

        Order returnedOrder = Order.builder()
                .id(502L)
                .orderCode("AP20261209003")
                .user(customerUser)
                .status(OrderStatus.returned)
                .build();

        OrderItem itemDiscontinued = OrderItem.builder().id(3L).order(returnedOrder).product(discontinuedProduct).quantity(1).build();
        OrderItem itemOutOfStock = OrderItem.builder().id(4L).order(returnedOrder).product(productInStock).variant(emptyVariant).quantity(1).build();

        when(userRepository.findByEmail(customerUser.getEmail())).thenReturn(Optional.of(customerUser));
        when(orderRepository.findByOrderCodeAndUserId("AP20261209003", customerUser.getId()))
                .thenReturn(Optional.of(returnedOrder));
        when(orderItemRepository.findByOrderId(502L)).thenReturn(List.of(itemDiscontinued, itemOutOfStock));
        when(productRepository.findById(20L)).thenReturn(Optional.of(discontinuedProduct));
        when(productRepository.findById(10L)).thenReturn(Optional.of(productInStock));
        when(productVariantRepository.findById(200L)).thenReturn(Optional.of(emptyVariant));

        ReorderResponse response = customerOrderService.reorderMyOrder(customerUser.getEmail(), "AP20261209003");

        assertEquals(0, response.getAddedCount());
        assertEquals(2, response.getSkippedItems().size());
        verify(cartItemRepository, never()).save(any(CartItem.class));
    }

    @Test
    @DisplayName("Chống IDOR khi người dùng mua lại đơn không thuộc về mình và chặn đơn đang chờ xử lý")
    void reorderMyOrder_RejectsForeignOrderAndPendingOrder() {
        when(userRepository.findByEmail(customerUser.getEmail())).thenReturn(Optional.of(customerUser));
        when(orderRepository.findByOrderCodeAndUserId("FOREIGN-001", customerUser.getId()))
                .thenReturn(Optional.empty());

        AppException notFoundEx = assertThrows(AppException.class,
                () -> customerOrderService.reorderMyOrder(customerUser.getEmail(), "FOREIGN-001"));
        assertEquals(HttpStatus.NOT_FOUND, notFoundEx.getStatus());

        Order pendingOrder = Order.builder()
                .id(503L)
                .orderCode("AP-PENDING-001")
                .user(customerUser)
                .status(OrderStatus.pending)
                .build();
        when(orderRepository.findByOrderCodeAndUserId("AP-PENDING-001", customerUser.getId()))
                .thenReturn(Optional.of(pendingOrder));

        AppException badReqEx = assertThrows(AppException.class,
                () -> customerOrderService.reorderMyOrder(customerUser.getEmail(), "AP-PENDING-001"));
        assertEquals(HttpStatus.BAD_REQUEST, badReqEx.getStatus());
    }
}
