package com.web.ap_sports.service.customer.impl;

import com.web.ap_sports.config.VNPayConfig;
import com.web.ap_sports.constant.StoreLocationConstants;
import com.web.ap_sports.dto.request.customer.CreateOrderRequest;
import com.web.ap_sports.dto.response.customer.DeliveryReviewResponse;
import com.web.ap_sports.dto.response.customer.OrderItemResponse;
import com.web.ap_sports.dto.response.customer.OrderResponse;
import com.web.ap_sports.dto.response.customer.ReorderResponse;
import com.web.ap_sports.dto.response.customer.ShippingAddressResponse;
import com.web.ap_sports.dto.response.customer.VNPayIpnResponse;
import com.web.ap_sports.entity.*;
import com.web.ap_sports.enums.OrderStatus;
import com.web.ap_sports.enums.ProductVariantStatus;
import com.web.ap_sports.enums.PaymentStatus;
import com.web.ap_sports.event.OrderPlacedEvent;
import com.web.ap_sports.event.OrderCancelledByCustomerEvent;
import com.web.ap_sports.exception.AppException;
import com.web.ap_sports.repository.*;
import com.web.ap_sports.repository.specification.OrderPaymentSpecificationHelper;
import com.web.ap_sports.service.common.EmailService;
import com.web.ap_sports.service.common.InventoryAlertService;
import com.web.ap_sports.service.common.VNPayService;
import com.web.ap_sports.service.customer.CustomerOrderService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import jakarta.persistence.criteria.Predicate;
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestTemplate;

import com.web.ap_sports.service.customer.ShippingAddressService;
import com.web.ap_sports.service.common.geocoding.GeocodingCascadeService;
import com.web.ap_sports.service.common.geocoding.GeoCoordinate;
import com.web.ap_sports.event.OrderPlacedEvent;
import com.web.ap_sports.event.OrderCancelledByCustomerEvent;
import org.springframework.context.ApplicationEventPublisher;

import java.math.BigDecimal;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor 
@Slf4j
public class CustomerOrderServiceImpl implements CustomerOrderService {

    private static final String DEFAULT_CLIENT_IP = "127.0.0.1";
    private static final long VNPAY_RETRY_WINDOW_HOURS = 24;
    private static final long RETURN_WINDOW_DAYS = 7;
    private static final int RETURN_REASON_MIN_LENGTH = 5;
    private static final int RETURN_REASON_MAX_LENGTH = 500;
    private static final DateTimeFormatter RETURN_DEADLINE_FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");
    private static final Set<OrderStatus> RETURNABLE_ORDER_STATUSES = EnumSet.of(
            OrderStatus.delivered,
            OrderStatus.completed
    );
    private static final Set<OrderStatus> REORDERABLE_ORDER_STATUSES = EnumSet.of(
            OrderStatus.delivered,
            OrderStatus.completed,
            OrderStatus.cancelled,
            OrderStatus.returned,
            OrderStatus.payment_failed
    );

    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final ReviewRepository reviewRepository;
    private final PaymentRepository paymentRepository;
    private final OrderStatusHistoryRepository orderStatusHistoryRepository;
    private final UserRepository userRepository;
    private final ShippingAddressRepository shippingAddressRepository;
    private final CartItemRepository cartItemRepository;
    private final CouponRepository couponRepository;
    private final ProductRepository productRepository;
    private final ProductVariantRepository productVariantRepository;
    private final ProductImageRepository productImageRepository;
    private final VNPayService vnPayService;
    private final EmailService emailService;
    private final ShippingAddressService shippingAddressService;
    private final GeocodingCascadeService geocodingCascadeService;
    private final DeliveryReviewRepository deliveryReviewRepository;
    private final com.web.ap_sports.service.common.OrderRealtimePublisher orderRealtimePublisher;
    private final ApplicationEventPublisher eventPublisher;
    private final InventoryAlertService inventoryAlertService;
    private final com.web.ap_sports.service.common.OrderInventoryService orderInventoryService;
    private final com.web.ap_sports.config.VNPayConfig vnPayConfig;
    private final com.web.ap_sports.service.common.GhnService ghnService;

    @Value("${app.shipping.ghn.api-url:https://online-gateway.ghn.vn/shiip/public-api/v2}")
    private String ghnApiUrl;

    @Value("${app.shipping.ghn.token:}")
    private String ghnToken;

    @Value("${app.shipping.ghn.shop-id:}")
    private String ghnShopId;


    @Override
    @Transactional
    public OrderResponse createOrder(String email, CreateOrderRequest request, String clientIp) {
        User user = getUserByEmail(email);

        // 1. Kiểm tra Giỏ hàng & Lọc theo sản phẩm đã chọn
        List<CartItem> cartItems;
        if (request.getCartItemIds() != null && !request.getCartItemIds().isEmpty()) {
            cartItems = cartItemRepository.findByUserIdAndIdIn(user.getId(), request.getCartItemIds());
        } else {
            cartItems = cartItemRepository.findByUserIdAndIsSelectedTrue(user.getId());
            if (cartItems.isEmpty()) {
                cartItems = cartItemRepository.findByUserIdOrderByCreatedAtDesc(user.getId());
            }
        }
        if (cartItems.isEmpty()) {
            throw new AppException("Vui lòng chọn ít nhất 1 sản phẩm từ giỏ hàng để tạo đơn hàng.", HttpStatus.BAD_REQUEST);
        }

        // 2. Kiểm tra Địa chỉ giao hàng
        ShippingAddress address = shippingAddressRepository.findByIdAndUserId(request.getShippingAddressId(), user.getId())
                .orElseThrow(() -> new AppException("Địa chỉ giao hàng không hợp lệ.", HttpStatus.NOT_FOUND));

        // 3. Tính tổng tiền & tổng trọng lượng (grams) của CÁC SẢN PHẨM ĐƯỢC CHỌN TRONG GIỎ HÀNG
        BigDecimal totalPrice = BigDecimal.ZERO;
        int totalWeight = 0;
        for (CartItem item : cartItems) {
            Product prodCheck = item.getProduct();
            if (prodCheck != null && "discontinued".equalsIgnoreCase(prodCheck.getStatus())) {
                throw new AppException("Sản phẩm [" + prodCheck.getName() + "] đã ngừng kinh doanh. Vui lòng bỏ chọn để tiếp tục.", HttpStatus.BAD_REQUEST);
            }
            if (item.getVariant() != null) {
                ProductVariant vCheck = item.getVariant();
                if (vCheck.getStatus() == ProductVariantStatus.DISCONTINUED) {
                    throw new AppException("Biến thể [" + (vCheck.getSku() != null ? vCheck.getSku() : "") + "] của sản phẩm " + (prodCheck != null ? "[" + prodCheck.getName() + "]" : "") + " đã ngừng kinh doanh. Vui lòng bỏ chọn để tiếp tục.", HttpStatus.BAD_REQUEST);
                }
            }
            BigDecimal price = item.getVariant() != null && item.getVariant().getPrice() != null
                    ? item.getVariant().getPrice()
                    : item.getProduct().getPrice();
            totalPrice = totalPrice.add(price.multiply(BigDecimal.valueOf(item.getQuantity())));

            Product p = item.getProduct();
            int w = (p != null && p.getWeight() != null && p.getWeight() > 0) ? p.getWeight() : 500;
            totalWeight += w * (item.getQuantity() != null ? item.getQuantity() : 1);
        }
        if (totalWeight <= 0) totalWeight = 500;

        // 4. Tính Phí giao hàng GHN thực tế từ Kho AP Sports ĐHCT (Ninh Kiều, Cần Thơ) theo tổng trọng lượng và tổng giá trị sản phẩm được chọn
        BigDecimal shippingFee = calculateGhnShippingFee(address.getDistrictId(), address.getWardCode(), totalWeight, totalPrice);
        if (shippingFee == null && request.getShippingFee() != null) {
            shippingFee = request.getShippingFee();
        }
        if (shippingFee == null) {
            shippingFee = BigDecimal.valueOf(30000);
        }
        log.info("[GHN Shipping Fee] Phí giao hàng cho {} sản phẩm được chọn (tổng {}g): {} VNĐ (districtId={}, wardCode={})",
                cartItems.size(), totalWeight, shippingFee, address.getDistrictId(), address.getWardCode());

        // 5. Áp dụng mã giảm giá (Coupon) nếu có & Ràng buộc loại giảm giá (FREESHIP vs FIXED vs PERCENT)
        Coupon appliedCoupon = null;
        BigDecimal discountAmount = BigDecimal.ZERO;
        if (request.getCouponCode() != null && !request.getCouponCode().isBlank()) {
            String code = request.getCouponCode().trim().toUpperCase();
            Coupon coupon = couponRepository.findByCodeIgnoreCaseForUpdate(code)
                    .orElseThrow(() -> new AppException("Mã giảm giá [" + code + "] không tồn tại trên hệ thống.", HttpStatus.BAD_REQUEST));

            LocalDateTime now = LocalDateTime.now();

            if (!Boolean.TRUE.equals(coupon.getIsActive()) || (coupon.getStatus() != null && !"active".equalsIgnoreCase(coupon.getStatus()))) {
                throw new AppException("Mã giảm giá [" + code + "] hiện đã bị tạm dừng hoặc không còn hoạt động.", HttpStatus.BAD_REQUEST);
            }
            if (coupon.getStartsAt() != null && coupon.getStartsAt().isAfter(now)) {
                throw new AppException("Mã giảm giá [" + code + "] chưa đến thời gian sử dụng.", HttpStatus.BAD_REQUEST);
            }
            if (coupon.getExpiresAt() != null && coupon.getExpiresAt().isBefore(now)) {
                throw new AppException("Mã giảm giá [" + code + "] đã hết hạn sử dụng.", HttpStatus.BAD_REQUEST);
            }
            if (coupon.getUsageLimit() != null && coupon.getUsedCount() != null && coupon.getUsedCount() >= coupon.getUsageLimit()) {
                throw new AppException("Rất tiếc, mã giảm giá [" + code + "] vừa hết lượt sử dụng trong tích tắc!", HttpStatus.BAD_REQUEST);
            }
            if (coupon.getUserUsageLimit() != null && coupon.getUserUsageLimit() > 0) {
                long userUsedCount = orderRepository.countByUserIdAndCouponIdAndStatusNotIn(
                        user.getId(), coupon.getId(), List.of(OrderStatus.cancelled, OrderStatus.payment_failed)
                );
                if (userUsedCount >= coupon.getUserUsageLimit()) {
                    throw new AppException("Tài khoản của bạn đã sử dụng hết lượt (" + coupon.getUserUsageLimit() + " lần) của mã giảm giá này.", HttpStatus.BAD_REQUEST);
                }
            }
            if (coupon.getMinOrderValue() != null && totalPrice.compareTo(coupon.getMinOrderValue()) < 0) {
                throw new AppException(String.format("Đơn hàng tối thiểu phải từ %,d VNĐ để áp dụng mã giảm giá này.", coupon.getMinOrderValue().longValue()), HttpStatus.BAD_REQUEST);
            }

            appliedCoupon = coupon;
            Coupon.CouponType type = coupon.getType();

            if (type == Coupon.CouponType.PERCENT) {
                BigDecimal percentRatio = coupon.getValue().divide(new BigDecimal("100"), 4, java.math.RoundingMode.HALF_UP);
                discountAmount = totalPrice.multiply(percentRatio).setScale(2, java.math.RoundingMode.HALF_UP);
                if (coupon.getMaxDiscountAmount() != null && coupon.getMaxDiscountAmount().compareTo(BigDecimal.ZERO) > 0) {
                    if (discountAmount.compareTo(coupon.getMaxDiscountAmount()) > 0) {
                        discountAmount = coupon.getMaxDiscountAmount();
                    }
                }
                if (discountAmount.compareTo(totalPrice) > 0) {
                    discountAmount = totalPrice;
                }
            } else if (type == Coupon.CouponType.FIXED) {
                discountAmount = coupon.getValue() != null ? coupon.getValue() : BigDecimal.ZERO;
                if (discountAmount.compareTo(totalPrice) > 0) {
                    discountAmount = totalPrice;
                }
            } else if (type == Coupon.CouponType.FREESHIP) {
                // FREESHIP chỉ trừ vào tiền ship, tối đa bằng phí ship thực tế
                discountAmount = coupon.getValue() != null ? coupon.getValue() : BigDecimal.ZERO;
                if (coupon.getMaxDiscountAmount() != null && coupon.getMaxDiscountAmount().compareTo(BigDecimal.ZERO) > 0) {
                    discountAmount = discountAmount.min(coupon.getMaxDiscountAmount());
                }
                discountAmount = discountAmount.min(shippingFee);
            }
        }

        BigDecimal finalAmount = totalPrice.add(shippingFee).subtract(discountAmount);
        if (finalAmount.compareTo(BigDecimal.ZERO) < 0) {
            finalAmount = BigDecimal.ZERO;
        }

        // 6. Mã đơn hàng ngẫu nhiên (Ví dụ: AP202609241530123)
        String orderCode = "AP" + LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyyMMddHHmmss"))
                + (100 + new Random().nextInt(900));

        // Mã vận đơn GHN tự động
        String trackingCode = "GHN-" + orderCode;

        // 7. Tra cứu bưu cục kho GHN gần nhất (gọi qua GhnService Bean riêng biệt để đảm bảo Propagation.NOT_SUPPORTED hoạt động, tránh HikariCP leak)
        Map<String, Object> ghnStationInfo = ghnService.fetchNearestGhnStation(address.getDistrictId(), address.getWardCode());

        // 8. Tọa độ GPS thực của Khách Hàng (lấy từ ShippingAddress, self-heal nếu thiếu)
        if (address.getLatitude() == null || address.getLatitude() == 0.0
                || address.getLongitude() == null || address.getLongitude() == 0.0) {
            log.warn("[Order] Địa chỉ ID: {} chưa có tọa độ trong DB, tiến hành self-heal geocode.", address.getId());
            shippingAddressService.ensureGeocodedIfMissing(address);
        }

        double customerLat = address.getLatitude() != null ? address.getLatitude() : 0.0;
        double customerLng = address.getLongitude() != null ? address.getLongitude() : 0.0;

        if (customerLat == 0.0 || customerLng == 0.0) {
            log.error("[Order] Không thể xác định tọa độ GPS cho đơn hàng, đơn sẽ không có vị trí khách chính xác. addressId={}", address.getId());
        }

        // Tạo Entity Order
        Order order = Order.builder()
                .orderCode(orderCode)
                .user(user)
                .totalPrice(totalPrice)
                .shippingFee(shippingFee)
                .discountAmount(discountAmount)
                .finalAmount(finalAmount)
                .status(OrderStatus.pending)
                .shippingAddress(address)
                .shippingProvider("GHN")
                .trackingCode(trackingCode)
                .gpsLatitude(customerLat)
                .gpsLongitude(customerLng)
                .coupon(appliedCoupon)
                .note(request.getNote())
                .build();

        if (ghnStationInfo != null) {
            // Station ID: sandbox trả 'station_id', production trả 'locationId'
            Object stationIdObj = ghnStationInfo.get("locationId");
            if (stationIdObj == null) stationIdObj = ghnStationInfo.get("station_id");
            if (stationIdObj == null) stationIdObj = ghnStationInfo.get("id");
            if (stationIdObj instanceof Number) {
                order.setGhnStationId(((Number) stationIdObj).intValue());
            } else if (stationIdObj != null) {
                try { order.setGhnStationId(Integer.parseInt(stationIdObj.toString())); } catch (Exception ignored) {}
            }

            // Station Name: sandbox trả 'name', production trả 'locationName'
            Object nameObj = ghnStationInfo.get("locationName");
            if (nameObj == null) nameObj = ghnStationInfo.get("name");
            if (nameObj != null) order.setGhnStationName(String.valueOf(nameObj));

            // Station Address
            Object addrObj = ghnStationInfo.get("address");
            if (addrObj != null) order.setGhnStationAddress(String.valueOf(addrObj));

            // Station Lat/Lng: production có, sandbox KHÔNG có
            Object latObj = ghnStationInfo.get("latitude");
            if (latObj == null) latObj = ghnStationInfo.get("lat");
            if (latObj instanceof Number) {
                order.setGhnStationLatitude(((Number) latObj).doubleValue());
            } else if (latObj != null) {
                try { order.setGhnStationLatitude(Double.parseDouble(latObj.toString())); } catch (Exception ignored) {}
            }

            Object lngObj = ghnStationInfo.get("longitude");
            if (lngObj == null) lngObj = ghnStationInfo.get("lng");
            if (lngObj == null) lngObj = ghnStationInfo.get("long");
            if (lngObj instanceof Number) {
                order.setGhnStationLongitude(((Number) lngObj).doubleValue());
            } else if (lngObj != null) {
                try { order.setGhnStationLongitude(Double.parseDouble(lngObj.toString())); } catch (Exception ignored) {}
            }

        }

        // Fallback: nếu không lấy được station ID từ GHN Sandbox
        if (order.getGhnStationId() == null) {
            int distId = address.getDistrictId() != null ? address.getDistrictId() : 1442;
            order.setGhnStationId(10000 + distId);
            order.setGhnStationName("Bưu cục GHN - " + (address.getCity() != null ? address.getCity() : "TP. Hồ Chí Minh"));
            order.setGhnStationAddress("Bưu cục GHN " + (address.getAddress() != null ? address.getAddress() : "khu vực trung tâm"));
        }

        // Gán tọa độ trạm bằng tọa độ GPS khách hàng (Single Source of Truth, 0ms latency)
        if (order.getGhnStationLatitude() == null || order.getGhnStationLatitude() == 0.0
                || order.getGhnStationLongitude() == null || order.getGhnStationLongitude() == 0.0) {
            order.setGhnStationLatitude(customerLat);
            order.setGhnStationLongitude(customerLng);
        }

        Order savedOrder = orderRepository.save(order);
        orderRealtimePublisher.publishOrderChanged(savedOrder);

        // 9. Lưu danh sách OrderItem & Trừ tồn kho
        List<OrderItem> orderItems = new ArrayList<>();
        for (CartItem cartItem : cartItems) {
            BigDecimal itemPrice = cartItem.getVariant() != null && cartItem.getVariant().getPrice() != null
                    ? cartItem.getVariant().getPrice()
                    : cartItem.getProduct().getPrice();

            BigDecimal costPrice = cartItem.getVariant() != null ? cartItem.getVariant().getCostPrice() : BigDecimal.ZERO;

            OrderItem orderItem = OrderItem.builder()
                    .order(savedOrder)
                    .product(cartItem.getProduct())
                    .variant(cartItem.getVariant())
                    .quantity(cartItem.getQuantity())
                    .price(itemPrice)
                    .costPrice(costPrice)
                    .build();
            orderItems.add(orderItemRepository.save(orderItem));

            // Khấu trừ số lượng tồn kho sản phẩm (Cả Product lẫn ProductVariant)
            Product product = cartItem.getProduct();
            if (product != null) {
                Product lockedProduct = productRepository.findByIdForUpdate(product.getId())
                        .orElseThrow(() -> new AppException("Sản phẩm không tồn tại", HttpStatus.NOT_FOUND));
                if ("discontinued".equalsIgnoreCase(lockedProduct.getStatus())) {
                    throw new AppException("Sản phẩm [" + lockedProduct.getName() + "] đã ngừng kinh doanh.", HttpStatus.BAD_REQUEST);
                }
                int currentProductStock = lockedProduct.getStock() != null ? lockedProduct.getStock() : 0;
                if (currentProductStock < cartItem.getQuantity()) {
                    throw new AppException("Sản phẩm " + lockedProduct.getName() + " không đủ số lượng trong kho.", HttpStatus.BAD_REQUEST);
                }
                int newProductStock = currentProductStock - cartItem.getQuantity();
                lockedProduct.setStock(newProductStock);
                if (newProductStock == 0) {
                    lockedProduct.setStatus("out_of_stock");
                }
                productRepository.save(lockedProduct);
            }

            if (cartItem.getVariant() != null) {
                ProductVariant variant = cartItem.getVariant();
                ProductVariant lockedVariant = productVariantRepository.findByIdForUpdate(variant.getId())
                        .orElseThrow(() -> new AppException("Phân loại hàng không tồn tại", HttpStatus.NOT_FOUND));
                if (lockedVariant.getStatus() == ProductVariantStatus.DISCONTINUED) {
                    throw new AppException("Phân loại hàng [" + lockedVariant.getSku() + "] của sản phẩm đã ngừng kinh doanh.", HttpStatus.BAD_REQUEST);
                }
                int currentVariantStock = lockedVariant.getStockQuantity() != null ? lockedVariant.getStockQuantity() : 0;
                if (currentVariantStock < cartItem.getQuantity()) {
                    throw new AppException("Phân loại hàng đã chọn của sản phẩm không đủ số lượng trong kho.", HttpStatus.BAD_REQUEST);
                }
                int newVariantStock = currentVariantStock - cartItem.getQuantity();
                lockedVariant.setStockQuantity(newVariantStock);
                inventoryAlertService.checkAndAlert(lockedVariant, currentVariantStock, newVariantStock);
                productVariantRepository.save(lockedVariant);
            }
        }

        boolean isVnPay = "VNPAY".equalsIgnoreCase(request.getPaymentMethod());

        // 9.5. Chỉ xóa sản phẩm khỏi giỏ hàng ngay lúc tạo đơn đối với COD.
        // Với VNPay, chỉ xóa các sản phẩm tương ứng sau khi thanh toán thành công (tránh mất giỏ hàng khi khách hủy/đóng trang VNPay).
        if (!isVnPay) {
            cartItemRepository.deleteAll(cartItems);
        }

        // 9.6. Khóa lượt sử dụng Coupon ngay khi tạo đơn (để rollback đúng nếu thất bại)
        if (appliedCoupon != null) {
            int used = appliedCoupon.getUsedCount() != null ? appliedCoupon.getUsedCount() : 0;
            appliedCoupon.setUsedCount(used + 1);
            couponRepository.save(appliedCoupon);
        }

        // 10. Ghi vết Lịch sử Trạng thái Đơn hàng (OrderStatusHistory)
        OrderStatusHistory history = OrderStatusHistory.builder()
                .order(savedOrder)
                .status("pending")
                .note("Đơn hàng đã được khởi tạo thành công trên hệ thống AP Sports.")
                .changedBy(user)
                .build();
        orderStatusHistoryRepository.save(history);

        // 11. Xử lý Phương thức Thanh Toán
        Payment.PaymentMethod pMethod = isVnPay ? Payment.PaymentMethod.vnpay : Payment.PaymentMethod.cash;

        Payment payment = Payment.builder()
                .order(savedOrder)
                .paymentMethod(pMethod)
                .vnpTxnRef(orderCode)
                .amount(finalAmount)
                .status(Payment.PaymentStatus.pending)
                .build();
        paymentRepository.save(payment);

        String paymentUrl = null;
        if (isVnPay) {
            paymentUrl = vnPayService.generatePaymentUrl(savedOrder, clientIp);
        } else {
            // Thanh toán COD: Gửi email xác nhận ngay
            emailService.sendOrderConfirmationEmail(
                    user.getEmail(),
                    user.getName() != null ? user.getName() : user.getEmail(),
                    orderCode,
                    finalAmount.toString(),
                    "Thanh toán khi nhận hàng (COD)"
            );
        }

        // Bắn event thông báo tới Admin và Staff
        eventPublisher.publishEvent(OrderPlacedEvent.builder()
                .orderId(savedOrder.getId())
                .orderCode(savedOrder.getOrderCode())
                .totalAmount(finalAmount)
                .senderId(user.getId())
                .build());

        return mapToOrderResponse(savedOrder, orderItems, payment, paymentUrl);
    }

    @Override
    @Transactional
    public OrderResponse processVNPayReturn(Map<String, String> queryParams) {
        String vnpTxnRef = queryParams.get("vnp_TxnRef");
        if (!vnPayService.verifyChecksum(queryParams)) {
            log.error("Cảnh báo: Chữ ký VNPay không hợp lệ! Dữ liệu có thể đã bị giả mạo. Mã đơn hàng (vnp_TxnRef): {}", vnpTxnRef);
            throw new AppException("Dữ liệu thanh toán không hợp lệ hoặc đã bị thay đổi (Invalid Checksum).", HttpStatus.BAD_REQUEST);
        }

        String vnpResponseCode = queryParams.get("vnp_ResponseCode");
        String vnpTransactionNo = queryParams.get("vnp_TransactionNo");

        if (vnpTxnRef == null || vnpTxnRef.isBlank()) {
            throw new AppException("Thiếu tham số mã đơn hàng vnp_TxnRef.", HttpStatus.BAD_REQUEST);
        }

        // Khóa bản ghi Order để chống race condition khi callback trùng hoặc gọi đồng thời
        Order lockedOrder = orderRepository.findByOrderCodeForUpdate(vnpTxnRef)
                .orElseThrow(() -> new AppException("Không tìm thấy đơn hàng mã " + vnpTxnRef, HttpStatus.NOT_FOUND));

        Payment payment = paymentRepository.findByOrderId(lockedOrder.getId())
                .orElseGet(() -> Payment.builder()
                        .order(lockedOrder)
                        .paymentMethod(Payment.PaymentMethod.vnpay)
                        .vnpTxnRef(vnpTxnRef)
                        .amount(lockedOrder.getFinalAmount())
                        .status(Payment.PaymentStatus.pending)
                        .build());

        // Kiểm tra phương thức thanh toán
        if (payment.getPaymentMethod() != Payment.PaymentMethod.vnpay) {
            throw new AppException("Phương thức thanh toán không hợp lệ.", HttpStatus.BAD_REQUEST);
        }

        // Kiểm tra TmnCode
        String vnpTmnCode = queryParams.get("vnp_TmnCode");
        if (vnpTmnCode == null || !vnpTmnCode.equals(vnPayConfig.getVnpTmnCode())) {
            log.error("Cảnh báo: vnp_TmnCode không khớp! Đơn hàng: {}. Mong đợi: {}, VNPay trả về: {}", vnpTxnRef, vnPayConfig.getVnpTmnCode(), vnpTmnCode);
            throw new AppException("Mã Merchant (vnp_TmnCode) không hợp lệ.", HttpStatus.BAD_REQUEST);
        }

        // Đối chiếu số tiền giao dịch (vnp_Amount) - bắt buộc
        String vnpAmountStr = queryParams.get("vnp_Amount");
        if (vnpAmountStr == null || vnpAmountStr.isBlank()) {
            throw new AppException("Thiếu tham số vnp_Amount từ VNPay.", HttpStatus.BAD_REQUEST);
        }
        try {
            long vnpAmount = Long.parseLong(vnpAmountStr);
            long expectedAmount = payment.getAmount().setScale(2, java.math.RoundingMode.HALF_UP).multiply(BigDecimal.valueOf(100)).longValue();
            if (vnpAmount != expectedAmount) {
                log.error("Cảnh báo: Sai lệch số tiền thanh toán! Đơn hàng: {}. Mong đợi: {}, VNPay trả về: {}", vnpTxnRef, expectedAmount, vnpAmount);
                throw new AppException("Số tiền thanh toán không khớp với đơn hàng.", HttpStatus.BAD_REQUEST);
            }
        } catch (NumberFormatException e) {
            throw new AppException("Định dạng số tiền không hợp lệ từ VNPay.", HttpStatus.BAD_REQUEST);
        }

        // Idempotency check toàn cục: Sau khi đã xác minh chữ ký, mã bảo mật và số tiền, mới kiểm tra trạng thái
        // Nếu giao dịch đã thành công/hoàn tiền thì không xử lý các callback đến sau (tránh cập nhật nhiều lần)
        if (payment.getStatus() == Payment.PaymentStatus.completed || payment.getStatus() == Payment.PaymentStatus.refunded) {
            return mapToOrderResponse(lockedOrder, orderItemRepository.findByOrderId(lockedOrder.getId()), payment, null);
        }

        payment.setVnpResponseCode(vnpResponseCode);
        if (vnpTransactionNo != null) payment.setTransactionId(vnpTransactionNo);
        
        String vnpPayDate = queryParams.get("vnp_PayDate");
        if (vnpPayDate != null && !vnpPayDate.isBlank()) {
            payment.setVnpPayDate(vnpPayDate);
        }

        String vnpTransactionStatus = queryParams.get("vnp_TransactionStatus");
        String retryUrl = null;

        if ("00".equals(vnpResponseCode) && "00".equals(vnpTransactionStatus)) {
            // Thanh toán VNPay THÀNH CÔNG
            payment.setStatus(Payment.PaymentStatus.completed);
            payment.setPaidAt(LocalDateTime.now());
            paymentRepository.save(payment);

            // Kiểm tra trạng thái đơn hàng (đơn hàng bị hủy nhưng tiền vẫn được thu)
            if (lockedOrder.getStatus() == OrderStatus.cancelled || lockedOrder.getStatus() == OrderStatus.returned) {
                log.warn("Nhận được callback thành công nhưng đơn hàng {} đã bị hủy/trả hàng. Tiến hành hoàn tiền tự động.", lockedOrder.getOrderCode());
                try {
                    boolean refundResult = vnPayService.refundPayment(payment, lockedOrder, DEFAULT_CLIENT_IP, "SystemAuto");
                    if (refundResult) {
                        payment.setStatus(Payment.PaymentStatus.refunded);
                        paymentRepository.save(payment);
                        
                        OrderStatusHistory history = OrderStatusHistory.builder()
                                .order(lockedOrder)
                                .status(lockedOrder.getStatus().getValue())
                                .note("Nhận được tiền từ VNPay nhưng đơn hàng đã bị hủy. Hệ thống tự động hoàn tiền thành công.")
                                .changedBy(lockedOrder.getUser())
                                .build();
                        orderStatusHistoryRepository.save(history);
                    }
                } catch (Exception e) {
                    log.error("Hoàn tiền tự động thất bại cho đơn hàng {}: {}", lockedOrder.getOrderCode(), e.getMessage());
                    OrderStatusHistory history = OrderStatusHistory.builder()
                            .order(lockedOrder)
                            .status(lockedOrder.getStatus().getValue())
                            .note("Nhận được tiền từ VNPay nhưng đơn hàng đã bị hủy. Tự động hoàn tiền thất bại. Vui lòng đối soát thủ công: " + e.getMessage())
                            .changedBy(lockedOrder.getUser())
                            .build();
                    orderStatusHistoryRepository.save(history);
                }
                return mapToOrderResponse(lockedOrder, orderItemRepository.findByOrderId(lockedOrder.getId()), payment, null);
            }

            // Nếu đơn hàng đang ở trạng thái không cho phép xử lý thành công (ngoại trừ pending, payment_failed)
            if (lockedOrder.getStatus() != OrderStatus.pending && lockedOrder.getStatus() != OrderStatus.payment_failed) {
                log.warn("Callback VNPay thành công nhưng đơn hàng đang ở trạng thái {}. Mã đơn: {}", lockedOrder.getStatus(), vnpTxnRef);
                return mapToOrderResponse(lockedOrder, orderItemRepository.findByOrderId(lockedOrder.getId()), payment, null);
            }

            // Nếu đơn hàng đang là payment_failed thì trừ lại tồn kho (vì trước đó đã được hoàn kho khi thất bại)
            if (lockedOrder.getStatus() == OrderStatus.payment_failed) {
                orderInventoryService.reDeductOrderStock(lockedOrder);
            }
            lockedOrder.setStatus(OrderStatus.pending);
            orderRepository.save(lockedOrder);
            orderRealtimePublisher.publishOrderChanged(lockedOrder);

            // Thanh toán VNPay thành công -> xóa các sản phẩm đã đặt khỏi giỏ hàng của khách
            removePurchasedItemsFromCart(lockedOrder);

            OrderStatusHistory history = OrderStatusHistory.builder()
                    .order(lockedOrder)
                    .status(OrderStatus.pending.getValue())
                    .note("Thanh toán trực tuyến thành công qua cổng VNPay (Mã giao dịch VNPay: " + (vnpTransactionNo != null ? vnpTransactionNo : "") + "). Đơn hàng đang chờ Admin xác nhận.")
                    .changedBy(lockedOrder.getUser())
                    .build();
            orderStatusHistoryRepository.save(history);

            emailService.sendOrderConfirmationEmail(
                    lockedOrder.getUser().getEmail(),
                    lockedOrder.getUser().getName() != null ? lockedOrder.getUser().getName() : lockedOrder.getUser().getEmail(),
                    lockedOrder.getOrderCode(),
                    lockedOrder.getFinalAmount().toString(),
                    "Thanh toán trực tuyến qua VNPay"
            );
        } else {
            if (payment.getStatus() == Payment.PaymentStatus.failed) {
                return mapToOrderResponse(lockedOrder, orderItemRepository.findByOrderId(lockedOrder.getId()), payment, null);
            }
            
            // Nếu đơn hàng đang ở trạng thái không cho phép thất bại (ngoại trừ pending, payment_failed)
            if (lockedOrder.getStatus() != OrderStatus.pending && lockedOrder.getStatus() != OrderStatus.payment_failed) {
                log.warn("Callback VNPay thất bại nhưng đơn hàng đang ở trạng thái {}. Mã đơn: {}", lockedOrder.getStatus(), vnpTxnRef);
                return mapToOrderResponse(lockedOrder, orderItemRepository.findByOrderId(lockedOrder.getId()), payment, null);
            }

            // Thanh toán VNPay THẤT BẠI hoặc HỦY BỎ
            payment.setStatus(Payment.PaymentStatus.failed);
            paymentRepository.save(payment);

            lockedOrder.setStatus(OrderStatus.payment_failed);
            orderRepository.save(lockedOrder);
            orderRealtimePublisher.publishOrderChanged(lockedOrder);
            
            // Hoàn lại tồn kho và coupon (không khôi phục giỏ hàng vì giỏ hàng VNPay chưa từng bị xóa lúc tạo đơn)
            orderInventoryService.releaseOrderResources(lockedOrder, false);

            OrderStatusHistory history = OrderStatusHistory.builder()
                    .order(lockedOrder)
                    .status(OrderStatus.payment_failed.getValue())
                    .note("Thanh toán VNPay không thành công hoặc bị hủy bỏ (Mã lỗi VNPay: " + vnpResponseCode + "). Tồn kho đã được hoàn trả.")
                    .changedBy(lockedOrder.getUser())
                    .build();
            orderStatusHistoryRepository.save(history);

            // Tự động tạo URL thanh toán mới sẵn sàng cho nút "Thanh toán lại"
            try {
                retryUrl = vnPayService.generatePaymentUrl(lockedOrder, DEFAULT_CLIENT_IP);
            } catch (Exception e) {
                log.warn("Không thể sinh lại paymentUrl cho đơn hàng #{}: {}", lockedOrder.getOrderCode(), e.getMessage());
            }
        }

        List<OrderItem> items = orderItemRepository.findByOrderId(lockedOrder.getId());
        return mapToOrderResponse(lockedOrder, items, payment, retryUrl);
    }

    @Override
    @Transactional
    public VNPayIpnResponse processVNPayIpn(Map<String, String> queryParams) {
        log.info("Bắt đầu xử lý VNPay IPN Webhook callback...");
        String vnpTxnRef = queryParams.get("vnp_TxnRef");

        // 1. Kiểm tra chữ ký Checksum
        if (!vnPayService.verifyChecksum(queryParams)) {
            log.error("VNPay IPN: Chữ ký không hợp lệ! Mã đơn: {}", vnpTxnRef);
            return VNPayIpnResponse.invalidChecksum();
        }

        if (vnpTxnRef == null || vnpTxnRef.isBlank()) {
            log.error("VNPay IPN: Thiếu mã đơn hàng vnp_TxnRef.");
            return VNPayIpnResponse.orderNotFound();
        }

        // 2. Tìm đơn hàng có khóa bi quan để chống race condition
        Optional<Order> orderOpt = orderRepository.findByOrderCodeForUpdate(vnpTxnRef);
        if (orderOpt.isEmpty()) {
            log.error("VNPay IPN: Không tìm thấy đơn hàng mã {}", vnpTxnRef);
            return VNPayIpnResponse.orderNotFound();
        }
        Order lockedOrder = orderOpt.get();

        Payment payment = paymentRepository.findByOrderId(lockedOrder.getId())
                .orElseGet(() -> Payment.builder()
                        .order(lockedOrder)
                        .paymentMethod(Payment.PaymentMethod.vnpay)
                        .vnpTxnRef(vnpTxnRef)
                        .amount(lockedOrder.getFinalAmount())
                        .status(Payment.PaymentStatus.pending)
                        .build());

        // 3. Kiểm tra TmnCode
        String vnpTmnCode = queryParams.get("vnp_TmnCode");
        if (vnpTmnCode == null || !vnpTmnCode.equals(vnPayConfig.getVnpTmnCode())) {
            log.error("VNPay IPN: vnp_TmnCode không khớp! Mong đợi: {}, VNPay gửi: {}", vnPayConfig.getVnpTmnCode(), vnpTmnCode);
            return VNPayIpnResponse.unknownError("Mã Merchant (vnp_TmnCode) không hợp lệ.");
        }

        // 4. Đối chiếu số tiền giao dịch
        String vnpAmountStr = queryParams.get("vnp_Amount");
        if (vnpAmountStr == null || vnpAmountStr.isBlank()) {
            return VNPayIpnResponse.invalidAmount();
        }
        try {
            long vnpAmount = Long.parseLong(vnpAmountStr);
            long expectedAmount = payment.getAmount().setScale(2, java.math.RoundingMode.HALF_UP).multiply(BigDecimal.valueOf(100)).longValue();
            if (vnpAmount != expectedAmount) {
                log.error("VNPay IPN: Sai lệch số tiền! Đơn {}. Mong đợi: {}, VNPay gửi: {}", vnpTxnRef, expectedAmount, vnpAmount);
                return VNPayIpnResponse.invalidAmount();
            }
        } catch (NumberFormatException e) {
            return VNPayIpnResponse.invalidAmount();
        }

        // 5. Kiểm tra Idempotency (nếu đơn hàng hoặc payment đã hoàn tất/hoàn tiền)
        if (payment.getStatus() == Payment.PaymentStatus.completed || payment.getStatus() == Payment.PaymentStatus.refunded) {
            log.info("VNPay IPN: Đơn hàng {} đã được xác nhận trước đó (Idempotent).", vnpTxnRef);
            return VNPayIpnResponse.alreadyConfirmed();
        }

        String vnpResponseCode = queryParams.get("vnp_ResponseCode");
        String vnpTransactionNo = queryParams.get("vnp_TransactionNo");
        String vnpPayDate = queryParams.get("vnp_PayDate");
        String vnpTransactionStatus = queryParams.get("vnp_TransactionStatus");

        payment.setVnpResponseCode(vnpResponseCode);
        if (vnpTransactionNo != null) payment.setTransactionId(vnpTransactionNo);
        if (vnpPayDate != null && !vnpPayDate.isBlank()) {
            payment.setVnpPayDate(vnpPayDate);
        }

        if ("00".equals(vnpResponseCode) && "00".equals(vnpTransactionStatus)) {
            // Thanh toán THÀNH CÔNG
            payment.setStatus(Payment.PaymentStatus.completed);
            payment.setPaidAt(LocalDateTime.now());
            paymentRepository.save(payment);

            if (lockedOrder.getStatus() == OrderStatus.cancelled || lockedOrder.getStatus() == OrderStatus.returned) {
                log.warn("VNPay IPN: Đơn hàng {} đã hủy nhưng thanh toán thành công. Tự động hoàn tiền.", lockedOrder.getOrderCode());
                try {
                    boolean refundResult = vnPayService.refundPayment(payment, lockedOrder, DEFAULT_CLIENT_IP, "SystemAuto");
                    if (refundResult) {
                        payment.setStatus(Payment.PaymentStatus.refunded);
                        paymentRepository.save(payment);

                        OrderStatusHistory history = OrderStatusHistory.builder()
                                .order(lockedOrder)
                                .status(lockedOrder.getStatus().getValue())
                                .note("Nhận được tiền từ VNPay IPN nhưng đơn hàng đã bị hủy. Hệ thống tự động hoàn tiền thành công.")
                                .changedBy(lockedOrder.getUser())
                                .build();
                        orderStatusHistoryRepository.save(history);
                    }
                } catch (Exception e) {
                    log.error("VNPay IPN: Hoàn tiền tự động thất bại cho đơn hàng {}: {}", lockedOrder.getOrderCode(), e.getMessage());
                }
                return VNPayIpnResponse.success();
            }

            if (lockedOrder.getStatus() != OrderStatus.pending && lockedOrder.getStatus() != OrderStatus.payment_failed) {
                log.warn("VNPay IPN: Đơn hàng {} đang ở trạng thái {}. Bỏ qua cập nhật.", vnpTxnRef, lockedOrder.getStatus());
                return VNPayIpnResponse.alreadyConfirmed();
            }

            if (lockedOrder.getStatus() == OrderStatus.payment_failed) {
                orderInventoryService.reDeductOrderStock(lockedOrder);
            }
            lockedOrder.setStatus(OrderStatus.pending);
            orderRepository.save(lockedOrder);
            orderRealtimePublisher.publishOrderChanged(lockedOrder);

            // Thanh toán VNPay thành công qua IPN -> xóa các sản phẩm đã đặt khỏi giỏ hàng
            removePurchasedItemsFromCart(lockedOrder);

            OrderStatusHistory history = OrderStatusHistory.builder()
                    .order(lockedOrder)
                    .status(OrderStatus.pending.getValue())
                    .note("Thanh toán trực tuyến thành công qua cổng VNPay IPN Webhook (Mã giao dịch: " + (vnpTransactionNo != null ? vnpTransactionNo : "") + "). Đơn hàng đang chờ Admin xác nhận.")
                    .changedBy(lockedOrder.getUser())
                    .build();
            orderStatusHistoryRepository.save(history);

            emailService.sendOrderConfirmationEmail(
                    lockedOrder.getUser().getEmail(),
                    lockedOrder.getUser().getName() != null ? lockedOrder.getUser().getName() : lockedOrder.getUser().getEmail(),
                    lockedOrder.getOrderCode(),
                    lockedOrder.getFinalAmount().toString(),
                    "Thanh toán trực tuyến qua VNPay"
            );
        } else {
            if (payment.getStatus() == Payment.PaymentStatus.failed) {
                return VNPayIpnResponse.alreadyConfirmed();
            }

            if (lockedOrder.getStatus() != OrderStatus.pending && lockedOrder.getStatus() != OrderStatus.payment_failed) {
                return VNPayIpnResponse.alreadyConfirmed();
            }

            // Thanh toán THẤT BẠI hoặc HỦY BỎ
            payment.setStatus(Payment.PaymentStatus.failed);
            paymentRepository.save(payment);

            lockedOrder.setStatus(OrderStatus.payment_failed);
            orderRepository.save(lockedOrder);
            orderRealtimePublisher.publishOrderChanged(lockedOrder);

            orderInventoryService.releaseOrderResources(lockedOrder, false);

            OrderStatusHistory history = OrderStatusHistory.builder()
                    .order(lockedOrder)
                    .status(OrderStatus.payment_failed.getValue())
                    .note("Thanh toán VNPay không thành công hoặc bị hủy bỏ qua IPN (Mã lỗi: " + vnpResponseCode + "). Tồn kho đã được hoàn trả.")
                    .changedBy(lockedOrder.getUser())
                    .build();
            orderStatusHistoryRepository.save(history);
        }

        return VNPayIpnResponse.success();
    }

    @Override
    @Transactional
    public OrderResponse retryVNPayPayment(String email, String orderCode, String clientIp) {
        User user = getUserByEmail(email);
        Order lockedOrder = orderRepository.findByOrderCodeAndUserIdForUpdate(orderCode, user.getId())
                .orElseThrow(() -> new AppException("Không tìm thấy đơn hàng yêu cầu.", HttpStatus.NOT_FOUND));

        if (lockedOrder.getStatus() != OrderStatus.pending && lockedOrder.getStatus() != OrderStatus.payment_failed) {
            throw new AppException("Đơn hàng không ở trạng thái cho phép thanh toán lại.", HttpStatus.BAD_REQUEST);
        }

        Payment payment = paymentRepository.findByOrderId(lockedOrder.getId())
                .orElseGet(() -> Payment.builder()
                        .order(lockedOrder)
                        .paymentMethod(Payment.PaymentMethod.vnpay)
                        .vnpTxnRef(orderCode)
                        .amount(lockedOrder.getFinalAmount())
                        .status(Payment.PaymentStatus.pending)
                        .build());
                        
        if (payment.getPaymentMethod() != Payment.PaymentMethod.vnpay) {
            throw new AppException("Phương thức thanh toán của đơn hàng không phải là VNPay.", HttpStatus.BAD_REQUEST);
        }

        if (payment.getStatus() == Payment.PaymentStatus.completed || payment.getStatus() == Payment.PaymentStatus.refunded) {
            throw new AppException("Đơn hàng này đã được thanh toán hoặc hoàn tiền.", HttpStatus.BAD_REQUEST);
        }

        // Giới hạn thời gian thanh toán lại VNPay trong vòng 24 giờ kể từ payments.created_at
        LocalDateTime retryAnchor = payment.getCreatedAt() != null ? payment.getCreatedAt() : lockedOrder.getCreatedAt();
        if (retryAnchor != null && retryAnchor.plusHours(VNPAY_RETRY_WINDOW_HOURS).isBefore(LocalDateTime.now())) {
            throw new AppException(
                    "Đơn hàng đã quá thời hạn thanh toán lại (24 giờ kể từ lúc tạo giao dịch). Vui lòng đặt đơn hàng mới!",
                    HttpStatus.BAD_REQUEST
            );
        }

        // Nếu đơn hàng đang bị payment_failed, tiến hành Trừ lại Tồn kho và chuyển về pending
        if (lockedOrder.getStatus() == OrderStatus.payment_failed) {
            orderInventoryService.reDeductOrderStock(lockedOrder);
            lockedOrder.setStatus(OrderStatus.pending);
            orderRepository.save(lockedOrder);
            orderRealtimePublisher.publishOrderChanged(lockedOrder);
        }


        payment.setStatus(Payment.PaymentStatus.pending);
        paymentRepository.save(payment);

        String paymentUrl = vnPayService.generatePaymentUrl(lockedOrder, clientIp);
        List<OrderItem> items = orderItemRepository.findByOrderId(lockedOrder.getId());
        return mapToOrderResponse(lockedOrder, items, payment, paymentUrl);
    }



    @Override
    @Transactional(readOnly = true)
    public OrderResponse getOrderByCode(String email, String orderCode) {
        User user = getUserByEmail(email);
        Order order = orderRepository.findByOrderCodeAndUserId(orderCode, user.getId())
                .orElseThrow(() -> new AppException("Không tìm thấy đơn hàng #" + orderCode, HttpStatus.NOT_FOUND));
        List<OrderItem> items = orderItemRepository.findByOrderId(order.getId());
        Payment payment = paymentRepository.findByOrderId(order.getId()).orElse(null);
        return mapToOrderResponse(order, items, payment, null);
    }

    @Override
    @Transactional(readOnly = true)
    public Page<OrderResponse> getMyOrders(String email, String status, String keyword, String sortBy, String sortDir, LocalDate startDate, LocalDate endDate, Pageable pageable) {
        return getMyOrders(email, status, null, null, keyword, sortBy, sortDir, startDate, endDate, pageable);
    }

    @Override
    @Transactional(readOnly = true)
    public Page<OrderResponse> getMyOrders(String email, String status, String paymentMethod, String paymentStatus, String keyword, String sortBy, String sortDir, LocalDate startDate, LocalDate endDate, Pageable pageable) {
        User user = getUserByEmail(email);

        Specification<Order> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("user").get("id"), user.getId()));

            if (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status.trim())) {
                OrderStatus orderStatus = OrderStatus.fromString(status.trim().toLowerCase());
                if (orderStatus != null) {
                    predicates.add(cb.equal(root.get("status"), orderStatus));
                }
            }

            // Lọc theo phương thức thanh toán & trạng thái thanh toán (Subquery bảng payments)
            OrderPaymentSpecificationHelper.buildPaymentPredicate(
                    root,
                    query,
                    cb,
                    paymentMethod,
                    paymentStatus
            ).ifPresent(predicates::add);

            if (keyword != null && !keyword.isBlank()) {
                String kw = "%" + keyword.trim().toLowerCase() + "%";
                Predicate pCode = cb.like(cb.lower(root.get("orderCode")), kw);
                Predicate pTrack = cb.like(cb.lower(root.get("trackingCode")), kw);
                predicates.add(cb.or(pCode, pTrack));
            }

            if (startDate != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), startDate.atStartOfDay()));
            }

            if (endDate != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("createdAt"), endDate.atTime(LocalTime.MAX)));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Sort.Direction direction = "ASC".equalsIgnoreCase(sortDir) ? Sort.Direction.ASC : Sort.Direction.DESC;
        String sortField = (sortBy != null && !sortBy.isBlank()) ? sortBy : "createdAt";
        Pageable customPageable = PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(), Sort.by(direction, sortField));

        Page<Order> orders = orderRepository.findAll(spec, customPageable);
        return orders.map(order -> {
            List<OrderItem> items = orderItemRepository.findByOrderId(order.getId());
            Payment payment = paymentRepository.findByOrderId(order.getId()).orElse(null);
            return mapToOrderResponse(order, items, payment, null);
        });
    }

    @Override
    @Transactional
    public OrderResponse cancelMyOrder(String email, String orderCode, String reason) {
        User user = getUserByEmail(email);
        Order lockedOrder = orderRepository.findByOrderCodeAndUserIdForUpdate(orderCode, user.getId())
                .orElseThrow(() -> new AppException("Không tìm thấy đơn hàng #" + orderCode, HttpStatus.NOT_FOUND));

        // Khách hàng chỉ được phép hủy đơn khi đơn CHƯA bàn giao bưu cục GHN (pending, confirmed, processing, payment_failed)
        if (lockedOrder.getStatus() == OrderStatus.shipped || lockedOrder.getStatus() == OrderStatus.shipping || lockedOrder.getStatus() == OrderStatus.delivered) {
            throw new AppException("Đơn hàng đã bàn giao bưu cục GHN / đang vận chuyển, không thể hủy bỏ!", HttpStatus.BAD_REQUEST);
        }
        if (lockedOrder.getStatus() == OrderStatus.completed || lockedOrder.getStatus() == OrderStatus.returned) {
            throw new AppException("Đơn hàng đã hoàn tất hoặc đã trả hàng, không thể hủy bỏ!", HttpStatus.BAD_REQUEST);
        }
        if (lockedOrder.getStatus() == OrderStatus.cancelled) {
            throw new AppException("Đơn hàng này đã bị hủy từ trước.", HttpStatus.BAD_REQUEST);
        }

        lockedOrder.setStatus(OrderStatus.cancelled);
        Order savedOrder = orderRepository.save(lockedOrder);
        orderRealtimePublisher.publishOrderChanged(savedOrder);

        // Hoàn lại tồn kho sản phẩm (Không khôi phục giỏ hàng khi khách chủ động hủy)
        orderInventoryService.releaseOrderResources(savedOrder, false);

        // Cập nhật trạng thái thanh toán
        paymentRepository.findByOrderId(savedOrder.getId()).ifPresent(payment -> {
            if (payment.getStatus() == Payment.PaymentStatus.completed) {
                if (payment.getPaymentMethod() == Payment.PaymentMethod.vnpay) {
                    try {
                        boolean refundResult = vnPayService.refundPayment(payment, savedOrder, DEFAULT_CLIENT_IP, user.getEmail());
                        if (refundResult) {
                            payment.setStatus(Payment.PaymentStatus.refunded);
                        }
                    } catch (Exception e) {
                        log.error("Lỗi hoàn tiền tự động khi khách hủy đơn {}: {}", savedOrder.getOrderCode(), e.getMessage());
                        OrderStatusHistory history = OrderStatusHistory.builder()
                                .order(savedOrder)
                                .status(OrderStatus.cancelled.getValue())
                                .note("Lỗi hoàn tiền tự động VNPay: " + e.getMessage() + ". Cần đối soát thủ công.")
                                .changedBy(user)
                                .build();
                        orderStatusHistoryRepository.save(history);
                    }
                } else {
                    log.warn("Đơn hàng {} có thanh toán (không phải VNPay) đã completed nhưng bị hủy. Chờ xử lý hoàn tiền/đối soát thủ công.", savedOrder.getOrderCode());
                    // Không đổi sang refunded vì COD/Tiền mặt chưa được hoàn tự động
                }
            } else if (payment.getStatus() == Payment.PaymentStatus.pending) {
                payment.setStatus(Payment.PaymentStatus.failed);
            }
            paymentRepository.save(payment);
        });

        // Ghi vết lịch sử
        String noteMsg = "Khách hàng hủy đơn hàng. " + (reason != null && !reason.isBlank() ? "Lý do: " + reason : "");
        OrderStatusHistory history = OrderStatusHistory.builder()
                .order(savedOrder)
                .status("cancelled")
                .note(noteMsg)
                .changedBy(user)
                .build();
        orderStatusHistoryRepository.save(history);

        List<OrderItem> items = orderItemRepository.findByOrderId(savedOrder.getId());
        Payment payment = paymentRepository.findByOrderId(savedOrder.getId()).orElse(null);

        // Bắn Event
        eventPublisher.publishEvent(OrderCancelledByCustomerEvent.builder()
                .orderId(savedOrder.getId())
                .orderCode(savedOrder.getOrderCode())
                .customerId(user.getId())
                .build());

        return mapToOrderResponse(savedOrder, items, payment, null);
    }

    @Override
    @Transactional
    public OrderResponse returnMyOrder(String email, String orderCode, String reason) {
        User user = getUserByEmail(email);
        // Khóa bi quan đơn hàng của chính chủ sở hữu để chống bấm đúp tạo trùng lịch sử/thông báo trả hàng
        Order order = orderRepository.findByOrderCodeAndUserIdForUpdate(orderCode, user.getId())
                .orElseThrow(() -> new AppException("Không tìm thấy đơn hàng #" + orderCode, HttpStatus.NOT_FOUND));

        if (order.getStatus() == OrderStatus.returned) {
            throw new AppException("Đơn hàng #" + orderCode + " đã được gửi yêu cầu trả hàng trước đó.", HttpStatus.BAD_REQUEST);
        }

        // Chỉ cho phép trả hàng khi đơn ĐÃ GIAO THÀNH CÔNG (delivered) hoặc ĐÃ HOÀN TẤT (completed)
        if (!RETURNABLE_ORDER_STATUSES.contains(order.getStatus())) {
            throw new AppException(
                    "Chỉ đơn hàng đã giao thành công mới có thể gửi yêu cầu trả hàng!",
                    HttpStatus.BAD_REQUEST
            );
        }

        // Kiểm tra bắt buộc nhập lý do trả hàng rõ ràng (5 - 500 ký tự)
        String cleanReason = reason != null ? reason.trim().replaceAll("\\s+", " ") : "";
        if (cleanReason.length() < RETURN_REASON_MIN_LENGTH) {
            throw new AppException(
                    "Vui lòng nhập rõ lý do trả hàng / hoàn tiền (tối thiểu " + RETURN_REASON_MIN_LENGTH + " ký tự).",
                    HttpStatus.BAD_REQUEST
            );
        }
        if (cleanReason.length() > RETURN_REASON_MAX_LENGTH) {
            cleanReason = cleanReason.substring(0, RETURN_REASON_MAX_LENGTH);
        }

        // Kiểm tra thời hạn trả hàng 7 ngày tính từ thời điểm giao hàng thành công theo đồng hồ máy chủ
        LocalDateTime deliveredAt = resolveOrderDeliveredAt(order);
        if (deliveredAt != null) {
            LocalDateTime returnDeadline = deliveredAt.plusDays(RETURN_WINDOW_DAYS);
            if (LocalDateTime.now().isAfter(returnDeadline)) {
                throw new AppException(
                        "Đơn hàng #" + orderCode + " đã quá thời hạn trả hàng " + RETURN_WINDOW_DAYS
                                + " ngày (hạn cuối: " + returnDeadline.format(RETURN_DEADLINE_FMT) + ").",
                        HttpStatus.BAD_REQUEST
                );
            }
            if (order.getDeliveredAt() == null) {
                order.setDeliveredAt(deliveredAt);
            }
        }

        order.setStatus(OrderStatus.returned);
        Order savedOrder = orderRepository.save(order);
        orderRealtimePublisher.publishOrderChanged(savedOrder);

        // Ghi vết lịch sử với lý do đã chuẩn hóa
        String noteMsg = "Khách hàng gửi yêu cầu Trả Hàng / Hoàn Tiền. Lý do: " + cleanReason;
        OrderStatusHistory history = OrderStatusHistory.builder()
                .order(savedOrder)
                .status("returned")
                .note(noteMsg)
                .changedBy(user)
                .build();
        orderStatusHistoryRepository.save(history);

        List<OrderItem> items = orderItemRepository.findByOrderId(savedOrder.getId());
        Payment payment = paymentRepository.findByOrderId(savedOrder.getId()).orElse(null);

        // Bắn Event thông báo cho quản trị viên & thủ kho
        eventPublisher.publishEvent(OrderCancelledByCustomerEvent.builder()
                .orderId(savedOrder.getId())
                .orderCode(savedOrder.getOrderCode())
                .customerId(user.getId())
                .build());

        return mapToOrderResponse(savedOrder, items, payment, null);
    }

    @Override
    @Transactional
    public OrderResponse completeMyOrder(String email, String orderCode) {
        User user = getUserByEmail(email);
        Order lockedOrder = orderRepository.findByOrderCodeAndUserIdForUpdate(orderCode, user.getId())
                .orElseThrow(() -> new AppException("Không tìm thấy đơn hàng #" + orderCode, HttpStatus.NOT_FOUND));

        if (lockedOrder.getStatus() == OrderStatus.completed) {
            List<OrderItem> items = orderItemRepository.findByOrderId(lockedOrder.getId());
            Payment payment = paymentRepository.findByOrderId(lockedOrder.getId()).orElse(null);
            return mapToOrderResponse(lockedOrder, items, payment, null);
        }

        // Khách hàng chỉ được phép xác nhận đã nhận hàng khi đơn hàng ĐÃ GIAO THÀNH CÔNG (delivered)
        if (lockedOrder.getStatus() != OrderStatus.delivered) {
            throw new AppException("Chỉ đơn hàng ở trạng thái [Đã Giao - delivered] mới có thể xác nhận đã nhận hàng!", HttpStatus.BAD_REQUEST);
        }

        // Bảo toàn mốc thời gian giao hàng trước khi đổi updatedAt sang thời điểm khách bấm hoàn tất
        if (lockedOrder.getDeliveredAt() == null) {
            lockedOrder.setDeliveredAt(resolveOrderDeliveredAt(lockedOrder));
        }

        lockedOrder.setStatus(OrderStatus.completed);
        Order savedOrder = orderRepository.save(lockedOrder);
        orderRealtimePublisher.publishOrderChanged(savedOrder);

        // Ghi vết lịch sử chuyển đổi trạng thái
        OrderStatusHistory history = OrderStatusHistory.builder()
                .order(savedOrder)
                .status(OrderStatus.completed.getValue())
                .note("Khách hàng [" + user.getName() + "] xác nhận đã nhận được hàng và hài lòng với sản phẩm.")
                .changedBy(user)
                .build();
        orderStatusHistoryRepository.save(history);

        log.info("Khách hàng [{}] đã xác nhận nhận hàng và hoàn tất đơn hàng #{}", user.getEmail(), savedOrder.getOrderCode());

        List<OrderItem> items = orderItemRepository.findByOrderId(savedOrder.getId());
        Payment payment = paymentRepository.findByOrderId(savedOrder.getId()).orElse(null);

        return mapToOrderResponse(savedOrder, items, payment, null);
    }




    /**
     * Xóa các sản phẩm đã đặt trong đơn VNPay khỏi giỏ hàng của khách sau khi thanh toán thành công.
     */
    private void removePurchasedItemsFromCart(Order order) {
        if (order == null || order.getUser() == null) return;
        Long userId = order.getUser().getId();
        List<OrderItem> items = orderItemRepository.findByOrderId(order.getId());
        for (OrderItem item : items) {
            if (item.getProduct() == null) continue;
            Optional<CartItem> existingOpt = item.getVariant() != null
                    ? cartItemRepository.findByUserIdAndProductIdAndVariantId(userId, item.getProduct().getId(), item.getVariant().getId())
                    : cartItemRepository.findByUserIdAndProductIdAndVariantIsNull(userId, item.getProduct().getId());
            existingOpt.ifPresent(existingItem -> {
                int remaining = (existingItem.getQuantity() != null ? existingItem.getQuantity() : 0)
                        - (item.getQuantity() != null ? item.getQuantity() : 0);
                if (remaining <= 0) {
                    cartItemRepository.delete(existingItem);
                } else {
                    existingItem.setQuantity(remaining);
                    cartItemRepository.save(existingItem);
                }
            });
        }
    }

    /**
     * Tính phí giao hàng GHN từ Kho AP Sports ĐHCT (Ninh Kiều, Cần Thơ - districtId=1442, wardCode="21211")
     * đến Quận/Huyện và Phường/Xã khách hàng.
     */
    private BigDecimal calculateGhnShippingFee(Integer toDistrictId, String toWardCode, Integer totalWeight, BigDecimal orderSubtotal) {
        return ghnService.calculateShippingFee(toDistrictId, toWardCode, totalWeight, orderSubtotal);
    }




    @Override
    @Transactional
    public void expirePendingVNPayOrder(Long orderId) {
        Order lockedOrder = orderRepository.findByIdForUpdate(orderId).orElse(null);
        if (lockedOrder == null || lockedOrder.getStatus() != OrderStatus.pending) {
            return;
        }

        Payment payment = paymentRepository.findByOrderId(lockedOrder.getId()).orElse(null);
        if (payment == null
                || payment.getPaymentMethod() != Payment.PaymentMethod.vnpay
                || payment.getStatus() != Payment.PaymentStatus.pending) {
            return;
        }

        lockedOrder.setStatus(OrderStatus.payment_failed);
        orderRepository.save(lockedOrder);
        orderRealtimePublisher.publishOrderChanged(lockedOrder);

        payment.setStatus(Payment.PaymentStatus.failed);
        paymentRepository.save(payment);

        // Hoàn trả tồn kho đã tạm giữ khi khách tạo đơn nhưng quá 15 phút chưa thanh toán
        orderInventoryService.releaseOrderResources(lockedOrder, false);

        OrderStatusHistory history = OrderStatusHistory.builder()
                .order(lockedOrder)
                .status(OrderStatus.payment_failed.getValue())
                .note("Đơn hàng VNPay quá hạn thanh toán (15 phút). Hệ thống tự động chuyển sang thanh toán thất bại và hoàn lại tồn kho.")
                .changedBy(lockedOrder.getUser())
                .build();
        orderStatusHistoryRepository.save(history);

        log.info("Đã tự động hết hạn đơn VNPay #{} sau 15 phút chờ thanh toán và hoàn trả tồn kho.", lockedOrder.getOrderCode());
    }

    @Override
    @Transactional
    public ReorderResponse reorderMyOrder(String email, String orderCode) {
        User user = getUserByEmail(email);

        // Chống IDOR: chỉ truy vấn đúng đơn hàng thuộc về chính chủ tài khoản đang đăng nhập
        Order order = orderRepository.findByOrderCodeAndUserId(orderCode, user.getId())
                .orElseThrow(() -> new AppException("Không tìm thấy đơn hàng #" + orderCode, HttpStatus.NOT_FOUND));

        // Chỉ cho phép mua lại với các đơn đã kết thúc / thanh toán thất bại để tránh trùng lặp với đơn đang xử lý
        if (order.getStatus() == null || !REORDERABLE_ORDER_STATUSES.contains(order.getStatus())) {
            throw new AppException("Chỉ có thể mua lại đơn hàng đã giao, hoàn tất, đã hủy, đã trả hàng hoặc thanh toán thất bại.", HttpStatus.BAD_REQUEST);
        }

        List<OrderItem> orderItems = orderItemRepository.findByOrderId(order.getId());
        if (orderItems == null || orderItems.isEmpty()) {
            throw new AppException("Đơn hàng #" + orderCode + " không có sản phẩm nào để mua lại.", HttpStatus.BAD_REQUEST);
        }

        int addedCount = 0;
        int selectedExistingCount = 0;
        List<String> addedItems = new ArrayList<>();
        List<String> skippedItems = new ArrayList<>();
        List<String> adjustedItems = new ArrayList<>();

        for (OrderItem item : orderItems) {
            ReorderItemOutcome outcome = processSingleReorderItem(user, item, addedItems, skippedItems, adjustedItems);
            if (outcome == ReorderItemOutcome.ADDED_OR_INCREMENTED) {
                addedCount++;
            } else if (outcome == ReorderItemOutcome.ALREADY_AT_STOCK_CAP) {
                selectedExistingCount++;
            }
        }

        String message = buildReorderMessage(order.getOrderCode(), addedCount, selectedExistingCount, skippedItems, adjustedItems);
        return ReorderResponse.builder()
                .orderCode(order.getOrderCode())
                .addedCount(addedCount)
                .addedItems(addedItems)
                .skippedItems(skippedItems)
                .adjustedItems(adjustedItems)
                .message(message)
                .build();
    }

    private enum ReorderItemOutcome {
        SKIPPED,
        ADDED_OR_INCREMENTED,
        ALREADY_AT_STOCK_CAP
    }

    /**
     * Kiểm tra tính khả dụng của từng sản phẩm/biến thể trong đơn cũ và đưa an toàn vào giỏ hàng.
     */
    private ReorderItemOutcome processSingleReorderItem(
            User user,
            OrderItem item,
            List<String> addedItems,
            List<String> skippedItems,
            List<String> adjustedItems
    ) {
        String fallbackLabel = buildReorderItemLabel(item.getProduct(), item.getVariant());
        if (item.getProduct() == null || item.getProduct().getId() == null) {
            skippedItems.add(fallbackLabel + " (Không còn tồn tại)");
            return ReorderItemOutcome.SKIPPED;
        }

        // Truy vấn bản ghi mới nhất từ DB để đảm bảo trạng thái và tồn kho chính xác tại thời điểm mua lại
        Product product = productRepository.findById(item.getProduct().getId()).orElse(null);
        if (product == null || "discontinued".equalsIgnoreCase(product.getStatus())) {
            skippedItems.add(fallbackLabel + " (Ngừng kinh doanh)");
            return ReorderItemOutcome.SKIPPED;
        }

        ProductVariant variant = null;
        if (item.getVariant() != null && item.getVariant().getId() != null) {
            variant = productVariantRepository.findById(item.getVariant().getId()).orElse(null);
            if (variant == null
                    || variant.getProduct() == null
                    || !variant.getProduct().getId().equals(product.getId())
                    || variant.getStatus() == ProductVariantStatus.DISCONTINUED) {
                skippedItems.add(buildReorderItemLabel(product, item.getVariant()) + " (Phân loại ngừng kinh doanh)");
                return ReorderItemOutcome.SKIPPED;
            }
        } else {
            // Nếu trước đây sản phẩm chưa có biến thể nhưng hiện tại đã chia phân loại mới -> bỏ qua để khách tự chọn đúng size/màu
            List<ProductVariant> existingVariants = productVariantRepository.findByProductId(product.getId());
            if (existingVariants != null && !existingVariants.isEmpty()) {
                skippedItems.add(product.getName() + " (Sản phẩm đã cập nhật phân loại mới)");
                return ReorderItemOutcome.SKIPPED;
            }
        }

        String itemLabel = buildReorderItemLabel(product, variant);
        int availableStock = resolveAvailableStock(product, variant);
        if (availableStock <= 0) {
            skippedItems.add(itemLabel + " (Hết hàng)");
            return ReorderItemOutcome.SKIPPED;
        }

        int requestedQty = (item.getQuantity() != null && item.getQuantity() > 0) ? item.getQuantity() : 1;
        Optional<CartItem> existingCartOpt = (variant != null)
                ? cartItemRepository.findByUserIdAndProductIdAndVariantId(user.getId(), product.getId(), variant.getId())
                : cartItemRepository.findByUserIdAndProductIdAndVariantIsNull(user.getId(), product.getId());

        int currentCartQty = existingCartOpt.map(CartItem::getQuantity).orElse(0);
        int remainingCapacity = Math.max(0, availableStock - currentCartQty);

        if (remainingCapacity == 0) {
            // Nếu giỏ hàng đã có đủ tối đa tồn kho hiện có, bật sẵn chọn để khách thanh toán ngay
            existingCartOpt.ifPresent(cartItem -> {
                cartItem.setIsSelected(true);
                cartItemRepository.save(cartItem);
            });
            adjustedItems.add(itemLabel + " (Đã đạt mức tồn kho tối đa " + availableStock + " trong giỏ)");
            return ReorderItemOutcome.ALREADY_AT_STOCK_CAP;
        }

        int actualAddQty = Math.min(requestedQty, remainingCapacity);
        if (actualAddQty < requestedQty) {
            adjustedItems.add(itemLabel + " (Thêm " + actualAddQty + "/" + requestedQty + " do giới hạn tồn kho)");
        } else {
            addedItems.add(itemLabel + " (x" + actualAddQty + ")");
        }

        final ProductVariant resolvedVariant = variant;
        CartItem cartItem = existingCartOpt.orElseGet(() -> CartItem.builder()
                .user(user)
                .product(product)
                .variant(resolvedVariant)
                .quantity(0)
                .isSelected(true)
                .build());

        cartItem.setQuantity(currentCartQty + actualAddQty);
        cartItem.setIsSelected(true);
        cartItemRepository.save(cartItem);
        return ReorderItemOutcome.ADDED_OR_INCREMENTED;
    }

    private int resolveAvailableStock(Product product, ProductVariant variant) {
        if (variant != null) {
            return variant.getStockQuantity() != null ? variant.getStockQuantity() : 0;
        }
        return product.getStock() != null ? product.getStock() : 0;
    }

    private String buildReorderItemLabel(Product product, ProductVariant variant) {
        String baseName = (product != null && product.getName() != null && !product.getName().isBlank())
                ? product.getName()
                : "Sản phẩm";
        if (variant == null) {
            return baseName;
        }
        String summary = com.web.ap_sports.util.VariantAttributeUtil.buildSummary(
                variant.getAttributes(),
                variant.getColor(),
                variant.getSize(),
                variant.getSku()
        );
        return (summary != null && !summary.isBlank()) ? baseName + " (" + summary + ")" : baseName;
    }

    private String buildReorderMessage(
            String orderCode,
            int addedCount,
            int selectedExistingCount,
            List<String> skippedItems,
            List<String> adjustedItems
    ) {
        if (addedCount == 0 && selectedExistingCount == 0) {
            return "Không thể mua lại đơn #" + orderCode + " do các sản phẩm hiện đã hết hàng hoặc ngừng kinh doanh.";
        }
        if (addedCount > 0 && skippedItems.isEmpty() && adjustedItems.isEmpty()) {
            return "Đã thêm toàn bộ " + addedCount + " sản phẩm từ đơn #" + orderCode + " vào giỏ hàng.";
        }
        if (addedCount > 0) {
            return "Đã thêm " + addedCount + " mặt hàng từ đơn #" + orderCode + " vào giỏ (một số món được điều chỉnh theo tồn kho hoặc bỏ qua do hết hàng).";
        }
        return "Các sản phẩm khả dụng trong đơn #" + orderCode + " đã đạt mức tối đa trong giỏ hàng và được chọn sẵn để thanh toán.";
    }

    private User getUserByEmail(String email) {
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new AppException("Không tìm thấy thông tin tài khoản người dùng.", HttpStatus.NOT_FOUND));
    }

    private OrderResponse mapToOrderResponse(Order order, List<OrderItem> items, Payment payment, String paymentUrl) {
        ShippingAddressResponse addressResp = null;
        if (order.getShippingAddress() != null) {
            ShippingAddress addr = order.getShippingAddress();
            addressResp = ShippingAddressResponse.builder()
                    .id(addr.getId())
                    .fullName(addr.getFullName())
                    .phone(addr.getPhone())
                    .address(addr.getAddress())
                    .city(addr.getCity())
                    .provinceId(addr.getProvinceId())
                    .districtId(addr.getDistrictId())
                    .wardCode(addr.getWardCode())
                    .latitude(addr.getLatitude())
                    .longitude(addr.getLongitude())
                    .isDefault(addr.isDefault())
                    .createdAt(addr.getCreatedAt())
                    .updatedAt(addr.getUpdatedAt())
                    .build();
        }

        List<Long> itemIds = (items != null ? items : Collections.<OrderItem>emptyList()).stream()
                .map(OrderItem::getId)
                .filter(java.util.Objects::nonNull)
                .collect(Collectors.toList());
        Set<Long> reviewedItemIds = itemIds.isEmpty() ? Collections.emptySet()
                : new HashSet<>(reviewRepository.findReviewedOrderItemIds(itemIds));

        List<OrderItemResponse> itemResps = (items != null ? items : Collections.<OrderItem>emptyList()).stream().map(item -> {
            String img = null;
            if (item.getProduct() != null) {
                List<ProductImage> pImages = productImageRepository.findByProductId(item.getProduct().getId());
                img = pImages.stream()
                        .filter(ProductImage::isPrimary)
                        .map(ProductImage::getImagePath)
                        .findFirst()
                        .orElseGet(() -> pImages.isEmpty() ? null : pImages.get(0).getImagePath());
            }

            return OrderItemResponse.builder()
                    .id(item.getId())
                    .productId(item.getProduct().getId())
                    .productName(item.getProduct().getName())
                    .productSlug(item.getProduct().getSlug())
                    .variantId(item.getVariant() != null ? item.getVariant().getId() : null)
                    .sku(item.getVariant() != null ? item.getVariant().getSku() : null)
                    .barcode(item.getVariant() != null ? (item.getVariant().getBarcode() != null ? item.getVariant().getBarcode() : item.getVariant().getSku()) : null)
                    .color(item.getVariant() != null ? item.getVariant().getColor() : null)
                    .size(item.getVariant() != null ? item.getVariant().getSize() : null)
                    .attributes(item.getVariant() != null ? item.getVariant().getAttributes() : null)
                    .variantSummary(item.getVariant() != null
                            ? com.web.ap_sports.util.VariantAttributeUtil.buildSummary(
                                    item.getVariant().getAttributes(),
                                    item.getVariant().getColor(),
                                    item.getVariant().getSize(),
                                    item.getVariant().getSku())
                            : null)
                    .quantity(item.getQuantity())
                    .price(item.getPrice())
                    .image(img)
                    .isReviewed(item.getId() != null && reviewedItemIds.contains(item.getId()))
                    .build();
        }).collect(Collectors.toList());

        String pMethod = payment != null && payment.getPaymentMethod() != null
                ? payment.getPaymentMethod().name().toUpperCase()
                : "COD";

        String pStatus = payment != null && payment.getStatus() != null
                ? payment.getStatus().name().toLowerCase()
                : "pending";

        String staffName = order.getProcessedByStaff() != null ? order.getProcessedByStaff().getName() : null;
        String shipperName = null;
        String shipperPhone = null;
        if (order.getAssignedShipper() != null) {
            shipperName = order.getAssignedShipper().getName();
            shipperPhone = order.getAssignedShipper().getPhoneNumber();
        }

        DeliveryReviewResponse deliveryReviewResp = deliveryReviewRepository.findByOrderId(order.getId())
                .map(CustomerDeliveryReviewServiceImpl::toCustomerResponse)
                .orElse(null);

        LocalDateTime deliveredAt = resolveOrderDeliveredAt(order);
        LocalDateTime returnDeadline = deliveredAt != null ? deliveredAt.plusDays(RETURN_WINDOW_DAYS) : null;
        boolean isStatusReturnable = order.getStatus() != null && RETURNABLE_ORDER_STATUSES.contains(order.getStatus());
        boolean returnEligible = false;
        String returnEligibilityNote = null;

        if (isStatusReturnable && deliveredAt != null && returnDeadline != null) {
            LocalDateTime now = LocalDateTime.now();
            if (!now.isAfter(returnDeadline)) {
                returnEligible = true;
                long remainingHours = java.time.temporal.ChronoUnit.HOURS.between(now, returnDeadline);
                long remainingDays = remainingHours / 24;
                if (remainingDays >= 1) {
                    returnEligibilityNote = "Hỗ trợ trả hàng trong 7 ngày đến "
                            + returnDeadline.format(RETURN_DEADLINE_FMT)
                            + " (còn " + remainingDays + " ngày)";
                } else {
                    returnEligibilityNote = "Hỗ trợ trả hàng đến "
                            + returnDeadline.format(RETURN_DEADLINE_FMT)
                            + " (còn " + Math.max(1, remainingHours) + " giờ)";
                }
            } else {
                returnEligibilityNote = "Đã quá thời hạn trả hàng 7 ngày (hạn cuối: "
                        + returnDeadline.format(RETURN_DEADLINE_FMT) + ")";
            }
        }

        return OrderResponse.builder()
                .id(order.getId())
                .orderCode(order.getOrderCode())
                .totalPrice(order.getTotalPrice())
                .shippingFee(order.getShippingFee())
                .discountAmount(order.getDiscountAmount())
                .finalAmount(order.getFinalAmount())
                .status(order.getStatus() != null ? order.getStatus().getValue() : OrderStatus.pending.getValue())
                .paymentMethod(pMethod)
                .paymentStatus(pStatus)
                .paymentCreatedAt(payment != null && payment.getCreatedAt() != null ? payment.getCreatedAt() : order.getCreatedAt())
                .couponCode(order.getCoupon() != null ? order.getCoupon().getCode() : null)
                .couponName(order.getCoupon() != null ? order.getCoupon().getName() : null)
                .paymentUrl(paymentUrl)
                .shippingAddress(addressResp)
                .trackingCode(order.getTrackingCode())
                .shippingProvider(order.getShippingProvider())
                .gpsLatitude(order.getGpsLatitude())
                .gpsLongitude(order.getGpsLongitude())
                .ghnStationId(order.getGhnStationId())
                .ghnStationName(order.getGhnStationName())
                .ghnStationAddress(order.getGhnStationAddress())
                .ghnStationLatitude(order.getGhnStationLatitude())
                .ghnStationLongitude(order.getGhnStationLongitude())
                .staffName(staffName)
                .shipperName(shipperName)
                .shipperPhone(shipperPhone)
                .note(order.getNote())
                .packVerified(Boolean.TRUE.equals(order.getPackVerified()))
                .deliveryReview(deliveryReviewResp)
                .items(itemResps)
                .deliveredAt(deliveredAt)
                .returnDeadline(returnDeadline)
                .returnEligible(returnEligible)
                .returnEligibilityNote(returnEligibilityNote)
                .createdAt(order.getCreatedAt())
                .updatedAt(order.getUpdatedAt())
                .build();
    }

    /**
     * Xác định mốc thời gian giao hàng thành công cố định cho đơn hàng:
     * 1. Ưu tiên cột deliveredAt lưu trực tiếp khi Shipper/Admin chuyển trạng thái sang delivered.
     * 2. Nếu là đơn cũ chưa có deliveredAt, tra cứu bản ghi 'delivered' mới nhất trong OrderStatusHistory.
     * 3. Fallback an toàn sang updatedAt/createdAt nếu dữ liệu lịch sử cũ chưa có log delivered.
     */
    private LocalDateTime resolveOrderDeliveredAt(Order order) {
        if (order == null) {
            return null;
        }
        if (order.getDeliveredAt() != null) {
            return order.getDeliveredAt();
        }
        OrderStatus st = order.getStatus();
        boolean hasReachedDelivery = st == OrderStatus.delivered
                || st == OrderStatus.completed
                || st == OrderStatus.returned;
        if (!hasReachedDelivery) {
            return null;
        }
        if (order.getId() != null) {
            Optional<OrderStatusHistory> deliveredLog = orderStatusHistoryRepository
                    .findFirstByOrderIdAndStatusOrderByCreatedAtDesc(order.getId(), OrderStatus.delivered.getValue());
            if (deliveredLog.isPresent() && deliveredLog.get().getCreatedAt() != null) {
                return deliveredLog.get().getCreatedAt();
            }
        }
        if (order.getUpdatedAt() != null) {
            return order.getUpdatedAt();
        }
        if (order.getCreatedAt() != null) {
            return order.getCreatedAt();
        }
        return st == OrderStatus.delivered ? LocalDateTime.now() : null;
    }
}
