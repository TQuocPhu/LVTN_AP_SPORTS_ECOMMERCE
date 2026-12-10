package com.web.ap_sports.service.admin.impl;

import com.web.ap_sports.dto.request.admin.AdminOrderFilterRequest;
import com.web.ap_sports.dto.request.admin.CancelOrderRequest;
import com.web.ap_sports.dto.request.admin.UpdateOrderStatusRequest;
import com.web.ap_sports.dto.response.admin.*;
import com.web.ap_sports.dto.response.customer.OrderItemResponse;
import com.web.ap_sports.dto.response.customer.ShippingAddressResponse;
import com.web.ap_sports.dto.response.customer.UserResponse;
import com.web.ap_sports.entity.Order;
import com.web.ap_sports.entity.OrderItem;
import com.web.ap_sports.entity.OrderStatusHistory;
import com.web.ap_sports.entity.Payment;
import com.web.ap_sports.entity.Product;
import com.web.ap_sports.entity.ProductImage;
import com.web.ap_sports.entity.ProductVariant;
import com.web.ap_sports.entity.ShippingAddress;
import com.web.ap_sports.entity.User;
import com.web.ap_sports.enums.OrderStatus;
import com.web.ap_sports.enums.PaymentStatus;
import com.web.ap_sports.exception.AppException;
import com.web.ap_sports.repository.*;
import com.web.ap_sports.repository.specification.OrderPaymentSpecificationHelper;
import com.web.ap_sports.service.admin.AdminOrderService;

import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import org.springframework.context.ApplicationEventPublisher;
import com.web.ap_sports.event.OrderStatusChangedEvent;
import com.web.ap_sports.service.common.InventoryAlertService;
import com.web.ap_sports.service.common.OrderRealtimePublisher;
import com.web.ap_sports.util.ShippingRouteUtils;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class AdminOrderServiceImpl implements AdminOrderService {

    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final OrderStatusHistoryRepository orderStatusHistoryRepository;
    private final PaymentRepository paymentRepository;
    private final ProductRepository productRepository;
    private final ProductVariantRepository productVariantRepository;
    private final ProductImageRepository productImageRepository;
    private final OrderRealtimePublisher orderRealtimePublisher;
    private final UserRepository userRepository;
    private final CouponRepository couponRepository;
    private final com.web.ap_sports.service.common.EmailService emailService;
    private final com.web.ap_sports.service.common.VNPayService vnPayService;
    private final ApplicationEventPublisher eventPublisher;
    private final InventoryAlertService inventoryAlertService;
    private final com.web.ap_sports.service.common.OrderInventoryService orderInventoryService;

    @Override
    @Transactional(readOnly = true)
    public Page<AdminOrderDetailResponse> getAdminOrders(AdminOrderFilterRequest filterRequest) {
        log.info("Admin/Staff truy vấn danh sách đơn hàng với bộ lọc: {}", filterRequest);

        int page = filterRequest.getPage() != null ? Math.max(0, filterRequest.getPage()) : 0;
        int size = filterRequest.getSize() != null ? Math.max(1, filterRequest.getSize()) : 10;
        String sortBy = filterRequest.getSortBy() != null && !filterRequest.getSortBy().isBlank() ? filterRequest.getSortBy() : "createdAt";
        Sort.Direction direction = "ASC".equalsIgnoreCase(filterRequest.getSortDir()) ? Sort.Direction.ASC : Sort.Direction.DESC;

        Pageable pageable = PageRequest.of(page, size, Sort.by(direction, sortBy));
        Specification<Order> spec = buildSpecification(filterRequest);

        Page<Order> orderPage = orderRepository.findAll(spec, pageable);
        return orderPage.map(this::mapToAdminOrderDetailResponse);
    }

    @Override
    @Transactional(readOnly = true)
    public AdminOrderSummaryResponse getOrderSummary() {
        log.info("Admin/Staff truy vấn báo cáo KPI tổng quan đơn hàng");

        long totalOrders = orderRepository.count();
        long pendingOrders = orderRepository.countByStatus(OrderStatus.pending);
        long confirmedOrders = orderRepository.countByStatus(OrderStatus.confirmed);
        long processingOrders = orderRepository.countByStatus(OrderStatus.processing);
        long shippedOrders = orderRepository.countByStatus(OrderStatus.shipped);
        long shippingOrders = orderRepository.countByStatus(OrderStatus.shipping);
        long deliveredOrders = orderRepository.countByStatus(OrderStatus.delivered);
        long completedOrders = orderRepository.countByStatus(OrderStatus.completed);
        long cancelledOrders = orderRepository.countByStatus(OrderStatus.cancelled);
        long returnedOrders = orderRepository.countByStatus(OrderStatus.returned);
        long paymentFailedOrders = orderRepository.countByStatus(OrderStatus.payment_failed);

        BigDecimal totalRevenue = orderRepository.sumDeliveredRevenue();
        if (totalRevenue == null) {
            totalRevenue = BigDecimal.ZERO;
        }

        return AdminOrderSummaryResponse.builder()
                .totalOrders(totalOrders)
                .pendingOrders(pendingOrders)
                .confirmedOrders(confirmedOrders)
                .processingOrders(processingOrders)
                .shippedOrders(shippedOrders)
                .shippingOrders(shippingOrders)
                .deliveredOrders(deliveredOrders)
                .completedOrders(completedOrders)
                .cancelledOrders(cancelledOrders)
                .returnedOrders(returnedOrders)
                .paymentFailedOrders(paymentFailedOrders)
                .totalRevenue(totalRevenue)
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    public AdminOrderDetailResponse getAdminOrderById(Long id) {
        Order order = orderRepository.findById(id)
                .orElseThrow(() -> new AppException("Không tìm thấy đơn hàng ID #" + id, HttpStatus.NOT_FOUND));
        return mapToAdminOrderDetailResponse(order);
    }

    @Override
    @Transactional(readOnly = true)
    public AdminOrderDetailResponse getAdminOrderByCode(String orderCode) {
        Order order = orderRepository.findByOrderCode(orderCode)
                .orElseThrow(() -> new AppException("Không tìm thấy đơn hàng mã #" + orderCode, HttpStatus.NOT_FOUND));
        return mapToAdminOrderDetailResponse(order);
    }

    @Override
    @Transactional
    public AdminOrderDetailResponse confirmOrder(Long id, String staffEmail) {
        User staff = getUserByEmail(staffEmail);
        // Sử dụng khóa bi quan PESSIMISTIC_WRITE để chống 2 nhân viên bấm xác nhận cùng 1 đơn tại cùng thời điểm
        Order order = orderRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new AppException("Không tìm thấy đơn hàng ID #" + id, HttpStatus.NOT_FOUND));

        // Nếu đơn đã được một nhân viên khác xác nhận trước đó thì chặn rõ ràng
        validateStaffOrderOwnership(order, staff);

        if (order.getStatus() != OrderStatus.pending) {
            String confirmedByInfo = order.getProcessedByStaff() != null
                    ? " (đã do nhân viên [" + order.getProcessedByStaff().getName() + "] tiếp nhận)"
                    : "";
            throw new AppException("Đơn hàng phải ở trạng thái [Chờ Duyệt - pending] mới có thể xác nhận đơn" + confirmedByInfo + ".", HttpStatus.BAD_REQUEST);
        }

        // Chặn tuyệt đối việc duyệt đơn VNPay khi khách chưa hoàn tất thanh toán
        validateVnPayPaidBeforeConfirm(order);

        // Chỉ cập nhật trạng thái ĐƠN HÀNG → confirmed.
        order.setStatus(OrderStatus.confirmed);
        order.setProcessedByStaff(staff);
        Order savedOrder = orderRepository.save(order);
        orderRealtimePublisher.publishOrderChanged(savedOrder);

        OrderStatusHistory history = OrderStatusHistory.builder()
                .order(savedOrder)
                .status(OrderStatus.confirmed.getValue())
                .note("Đơn hàng đã được nhân viên [" + staff.getName() + "] xác nhận thành công.")
                .changedBy(staff)
                .build();
        orderStatusHistoryRepository.save(history);

        log.info("Nhân viên [{}] đã xác nhận đơn hàng #{}", staff.getEmail(), savedOrder.getOrderCode());
        return mapToAdminOrderDetailResponse(savedOrder);
    }

    /**
     * Kiểm tra quyền sở hữu đơn hàng đối với vai trò Nhân viên bán hàng (STAFF):
     * - Khi một đơn hàng đã có nhân viên xác nhận phụ trách (processedByStaff != null),
     *   một tài khoản STAFF khác tuyệt đối không được phép thay đổi trạng thái hoặc hủy đơn đó.
     * - Vai trò ADMIN vẫn giữ toàn quyền điều phối khi cần hỗ trợ; các vai trò kho vận (WAREHOUSE_MANAGER,
     *   GHN_STATION, GHN_SHIPPER) thực hiện bước nghiệp vụ kho/giao hàng riêng mà không chạm vào processedByStaff.
     */
    private void validateStaffOrderOwnership(Order order, User actor) {
        if (order == null || actor == null || actor.getRole() == null) {
            return;
        }
        String actorRole = actor.getRole().getName();
        if ("STAFF".equalsIgnoreCase(actorRole)
                && order.getProcessedByStaff() != null
                && order.getProcessedByStaff().getId() != null
                && !order.getProcessedByStaff().getId().equals(actor.getId())) {
            String ownerName = order.getProcessedByStaff().getName() != null
                    ? order.getProcessedByStaff().getName()
                    : order.getProcessedByStaff().getEmail();
            throw new AppException(
                    "Đơn hàng #" + order.getOrderCode() + " đã do nhân viên [" + ownerName + "] xác nhận và phụ trách. Bạn không có quyền thay đổi trạng thái hoặc hủy đơn của nhân viên khác!",
                    HttpStatus.FORBIDDEN
            );
        }
    }

    @Override
    @Transactional
    public AdminOrderDetailResponse updateOrderStatus(Long id, UpdateOrderStatusRequest request, String staffEmail) {
        User staff = getUserByEmail(staffEmail);
        Order order = orderRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new AppException("Không tìm thấy đơn hàng ID #" + id, HttpStatus.NOT_FOUND));

        // Chặn tuyệt đối nhân viên bán hàng (STAFF) thay đổi trạng thái của đơn hàng đã do nhân viên khác xác nhận phụ trách
        validateStaffOrderOwnership(order, staff);

        String newStatusStr = request.getStatus().trim().toLowerCase();
        OrderStatus newStatus = OrderStatus.fromString(newStatusStr);
        if (newStatus == null) {
            throw new AppException("Trạng thái đơn hàng [" + request.getStatus() + "] không hợp lệ.", HttpStatus.BAD_REQUEST);
        }

        // Nếu yêu cầu hủy → delegate sang cancelOrder để kiểm tra điều kiện hủy (chỉ hủy được khi chưa gửi GHN)
        if (newStatus == OrderStatus.cancelled) {
            CancelOrderRequest cancelReq = new CancelOrderRequest(request.getNote() != null ? request.getNote() : "Hủy bởi nhân viên quản trị");
            return cancelOrder(id, cancelReq, staffEmail);
        }

        // Kiểm tra ràng buộc chuyển trạng thái nghiêm ngặt (Strict State Machine)
        if (newStatus == OrderStatus.confirmed) {
            if (order.getStatus() != OrderStatus.pending) {
                throw new AppException("Đơn hàng phải ở trạng thái [Chờ Duyệt - pending] mới có thể xác nhận đơn.", HttpStatus.BAD_REQUEST);
            }
            validateVnPayPaidBeforeConfirm(order);
        }
        if (newStatus == OrderStatus.processing) {
            if (order.getStatus() != OrderStatus.confirmed) {
                throw new AppException("Đơn hàng phải ở trạng thái [Đã Duyệt - confirmed] mới có thể xuất kho AP Sports!", HttpStatus.BAD_REQUEST);
            }
            if (!Boolean.TRUE.equals(order.getPackVerified())) {
                throw new AppException("Đơn hàng #" + order.getOrderCode() + " chưa được bộ phận kho kiểm đếm Barcode 100%. Vui lòng hoàn tất kiểm đếm Barcode & niêm phong đóng gói trước khi chuyển sang Đang đóng gói / xuất kho (processing)!", HttpStatus.BAD_REQUEST);
            }
        }
        if (newStatus == OrderStatus.shipped && order.getStatus() != OrderStatus.processing) {
            throw new AppException("Đơn hàng phải ở trạng thái [Đang Đóng Gói - processing] mới có thể bàn giao Bưu cục GHN!", HttpStatus.BAD_REQUEST);
        }
        if (newStatus == OrderStatus.shipping && order.getStatus() != OrderStatus.shipped) {
            throw new AppException("Đơn hàng phải ở trạng thái [Đã Bàn Giao GHN - shipped] mới có thể xuất phát giao hàng!", HttpStatus.BAD_REQUEST);
        }
        if (newStatus == OrderStatus.delivered && order.getStatus() != OrderStatus.shipping) {
            throw new AppException("Đơn hàng phải ở trạng thái [Đang Giao - shipping] mới có thể xác nhận đã giao thành công!", HttpStatus.BAD_REQUEST);
        }
        if (newStatus == OrderStatus.completed && order.getStatus() != OrderStatus.delivered) {
            throw new AppException("Đơn hàng phải ở trạng thái [Đã Giao - delivered] mới có thể xác nhận hoàn tất đơn hàng!", HttpStatus.BAD_REQUEST);
        }

        String oldStatusStr = order.getStatus().getValue();
        String actorRole = staff.getRole() != null ? staff.getRole().getName() : "";
        // Chỉ gán nhân viên phụ trách đơn (processedByStaff) khi xác nhận đơn mới chưa có người nhận;
        // bảo toàn 100% processedByStaff khi Thủ kho đóng gói/xuất kho, Bưu cục GHN, Tài xế hoặc Admin chuyển trạng thái vận hành.
        if (order.getProcessedByStaff() == null && newStatus == OrderStatus.confirmed && ("STAFF".equals(actorRole) || "ADMIN".equals(actorRole))) {
            order.setProcessedByStaff(staff);
        }

        // Phân công tài xế giao hàng khi chuyển sang trạng thái 'shipping'
        if (newStatus == OrderStatus.shipping) {
            if (request.getShipperId() != null) {
                User assignedShipper = validateAndGetActiveShipper(request.getShipperId());

                // Kiểm tra ràng buộc tuyến Tỉnh/Thành phố dựa trên các đơn đang ở trạng thái 'shipping' gắn với assigned_shipper_id
                List<Order> activeShippingOrders = orderRepository.findByAssignedShipperIdAndStatusWithAddress(
                        assignedShipper.getId(), OrderStatus.shipping
                );
                if (activeShippingOrders != null) {
                    for (Order activeOrder : activeShippingOrders) {
                        if (!activeOrder.getId().equals(order.getId())
                                && !ShippingRouteUtils.isSameProvince(activeOrder.getShippingAddress(), order.getShippingAddress())) {
                            throw new AppException(
                                    "Tài xế [" + assignedShipper.getName() + "] hiện đang giao đơn #"
                                            + activeOrder.getOrderCode() + " tại ["
                                            + ShippingRouteUtils.resolveProvinceLabel(activeOrder.getShippingAddress())
                                            + "], không thể nhận thêm đơn giao khác tuyến đến ["
                                            + ShippingRouteUtils.resolveProvinceLabel(order.getShippingAddress()) + "] cùng lúc!",
                                    HttpStatus.BAD_REQUEST
                            );
                        }
                    }
                }

                order.setAssignedShipper(assignedShipper);
            } else if ("GHN_STATION".equals(actorRole)) {
                throw new AppException("Vui lòng chọn tài xế giao hàng (GHN_SHIPPER) trước khi xuất phát giao hàng!", HttpStatus.BAD_REQUEST);
            }
        }

        // Ràng buộc đúng tài xế được gán mới được xác nhận giao thành công
        if (newStatus == OrderStatus.delivered && "GHN_SHIPPER".equals(actorRole)) {
            if (order.getAssignedShipper() != null && !order.getAssignedShipper().getId().equals(staff.getId())) {
                throw new AppException(
                        "Đơn hàng này đã được phân công cho tài xế [" + order.getAssignedShipper().getName() + "]. Bạn không thể xác nhận giao thay!",
                        HttpStatus.FORBIDDEN
                );
            }
            if (order.getAssignedShipper() == null) {
                order.setAssignedShipper(staff);
            }
        } else if ("GHN_SHIPPER".equals(actorRole) && order.getAssignedShipper() == null) {
            order.setAssignedShipper(staff);
        }
        order.setStatus(newStatus);
        // Khi Shipper / Quản trị xác nhận giao hàng thành công, lưu cố định mốc thời gian deliveredAt (chỉ ghi 1 lần đầu)
        if (newStatus == OrderStatus.delivered && order.getDeliveredAt() == null) {
            order.setDeliveredAt(LocalDateTime.now());
        }
        Order savedOrder = orderRepository.save(order);
        orderRealtimePublisher.publishOrderChanged(savedOrder);

        // Quy tắc cập nhật trạng thái THANH TOÁN:
        // - Chỉ cập nhật payment status khi đơn hàng đến trạng thái 'delivered' (đã giao thành công).
        // - Chỉ áp dụng cho đơn COD (cash): chuyển payment từ pending → completed.
        // - Đơn VNPay: payment status đã được xử lý bởi callback VNPay (completed hoặc failed).
        //   Khi admin đánh dấu delivered cho VNPay, payment đã completed từ trước → không đổi gì.
        if (newStatus == OrderStatus.delivered) {
            paymentRepository.findByOrderId(savedOrder.getId()).ifPresent(payment -> {
                boolean isCod = payment.getPaymentMethod() == Payment.PaymentMethod.cash;
                boolean notYetPaid = payment.getStatus() != Payment.PaymentStatus.completed;
                if (isCod && notYetPaid) {
                    payment.setStatus(Payment.PaymentStatus.completed);
                    payment.setPaidAt(LocalDateTime.now());
                    paymentRepository.save(payment);
                    log.info("Đơn COD #{}: thanh toán được đánh dấu hoàn thành khi đơn hàng đã giao.", savedOrder.getOrderCode());
                }
            });
        }

        String note = request.getNote() != null && !request.getNote().isBlank()
                ? request.getNote()
                : "Nhân viên [" + staff.getName() + "] đã cập nhật trạng thái đơn hàng sang: " + newStatus.getValue().toUpperCase();

        OrderStatusHistory history = OrderStatusHistory.builder()
                .order(savedOrder)
                .status(newStatus.getValue())
                .note(note)
                .changedBy(staff)
                .build();
        orderStatusHistoryRepository.save(history);

        log.info("Nhân viên [{}] đã cập nhật đơn hàng #{} sang trạng thái [{}]", staff.getEmail(), savedOrder.getOrderCode(), newStatus.getValue());

        eventPublisher.publishEvent(OrderStatusChangedEvent.builder()
                .orderId(savedOrder.getId())
                .orderCode(savedOrder.getOrderCode())
                .oldStatus(oldStatusStr)
                .newStatus(newStatus.getValue())
                .customerId(savedOrder.getUser().getId())
                .adminId(staff.getId())
                .build());

        return mapToAdminOrderDetailResponse(savedOrder);
    }

    @Override
    @Transactional
    public AdminOrderDetailResponse cancelOrder(Long id, CancelOrderRequest request, String staffEmail) {
        User staff = getUserByEmail(staffEmail);
        Order lockedOrder = orderRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new AppException("Không tìm thấy đơn hàng ID #" + id, HttpStatus.NOT_FOUND));

        // Chặn nhân viên bán hàng (STAFF) tự ý hủy đơn hàng đã do nhân viên khác xác nhận và quản lý
        validateStaffOrderOwnership(lockedOrder, staff);

        if (lockedOrder.getStatus() == OrderStatus.shipped || lockedOrder.getStatus() == OrderStatus.shipping || lockedOrder.getStatus() == OrderStatus.delivered) {
            throw new AppException("Đơn hàng đã bàn giao bưu cục GHN / đang vận chuyển, không thể hủy bỏ!", HttpStatus.BAD_REQUEST);
        }
        if (lockedOrder.getStatus() == OrderStatus.completed || lockedOrder.getStatus() == OrderStatus.returned) {
            throw new AppException("Đơn hàng đã hoàn thành hoặc đã trả hàng, không thể hủy bỏ!", HttpStatus.BAD_REQUEST);
        }
        if (lockedOrder.getStatus() == OrderStatus.cancelled) {
            throw new AppException("Đơn hàng này đã bị hủy từ trước.", HttpStatus.BAD_REQUEST);
        }

        String oldStatusStr = lockedOrder.getStatus().getValue();
        lockedOrder.setStatus(OrderStatus.cancelled);
        // Bảo toàn nhân viên bán hàng đã phụ trách trước đó (nếu có), không ghi đè bởi người bấm hủy.
        // Người thực hiện thao tác hủy đã được ghi nhận đầy đủ vào OrderStatusHistory.changedBy
        Order savedOrder = orderRepository.save(lockedOrder);
        orderRealtimePublisher.publishOrderChanged(savedOrder);

        // Hoàn trả tồn kho cho Product và Variant
        orderInventoryService.releaseOrderResources(savedOrder, false);

        // Quy tắc cập nhật trạng thái THANH TOÁN khi hủy đơn:
        // - Nếu payment.status = completed (KH đã thanh toán xong, chủ yếu qua VNPay)
        //   → Chuyển thành 'refunded' (Mô phỏng hoàn tiền)
        // - Nếu payment.status = pending (COD chưa trả, hoặc VNPay chưa hoàn tất)
        //   → Chuyển thành 'failed' (Đơn hủy không thu được tiền)
        paymentRepository.findByOrderId(savedOrder.getId()).ifPresent(payment -> {
            if (payment.getStatus() == Payment.PaymentStatus.completed) {
                if (payment.getPaymentMethod() == Payment.PaymentMethod.vnpay) {
                    try {
                        boolean refundResult = vnPayService.refundPayment(payment, savedOrder, "127.0.0.1", staff.getEmail());
                        if (refundResult) {
                            payment.setStatus(Payment.PaymentStatus.refunded);
                            log.info("Đơn #{}: hủy sau khi đã thanh toán → payment chuyển thành REFUNDED.", savedOrder.getOrderCode());
                        }
                    } catch (Exception e) {
                        log.error("Lỗi hoàn tiền khi Admin hủy đơn {}: {}", savedOrder.getOrderCode(), e.getMessage());
                        OrderStatusHistory history = OrderStatusHistory.builder()
                                .order(savedOrder)
                                .status(OrderStatus.cancelled.getValue())
                                .note("Lỗi hoàn tiền tự động VNPay: " + e.getMessage() + ". Cần đối soát thủ công.")
                                .changedBy(staff)
                                .build();
                        orderStatusHistoryRepository.save(history);
                    }
                } else {
                    // Đã thanh toán qua phương thức khác (COD) → không tự động refund vì Admin thu tay
                    log.info("Đơn #{}: hủy sau khi đã đánh dấu completed (COD) → chờ hoàn tiền/đối soát thủ công.", savedOrder.getOrderCode());
                }
            } else if (payment.getStatus() == Payment.PaymentStatus.pending) {
                // Chưa thanh toán → hủy đơn thì cũng hủy luôn payment
                payment.setStatus(Payment.PaymentStatus.failed);
                log.info("Đơn #{}: hủy khi chưa thanh toán → payment chuyển thành FAILED.", savedOrder.getOrderCode());
            }
            // Nếu payment đã là failed/refunded → không thay đổi
            paymentRepository.save(payment);
        });

        String note = "Đơn hàng đã bị hủy bởi nhân viên [" + staff.getName() + "]. Lý do: " + request.getReason();
        OrderStatusHistory history = OrderStatusHistory.builder()
                .order(savedOrder)
                .status("cancelled")
                .note(note)
                .changedBy(staff)
                .build();
        orderStatusHistoryRepository.save(history);

        log.info("Nhân viên [{}] đã hủy đơn hàng #{} với lý do: {}", staff.getEmail(), savedOrder.getOrderCode(), request.getReason());

        eventPublisher.publishEvent(OrderStatusChangedEvent.builder()
                .orderId(savedOrder.getId())
                .orderCode(savedOrder.getOrderCode())
                .oldStatus(oldStatusStr)
                .newStatus(OrderStatus.cancelled.getValue())
                .customerId(savedOrder.getUser().getId())
                .adminId(staff.getId())
                .build());

        return mapToAdminOrderDetailResponse(savedOrder);
    }

    @Override
    @Transactional
    public AdminOrderDetailResponse markOrderRefunded(Long id, String staffEmail) {
        User staff = getUserByEmail(staffEmail);
        Order lockedOrder = orderRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new AppException("Không tìm thấy đơn hàng ID #" + id, HttpStatus.NOT_FOUND));

        if (lockedOrder.getStatus() != OrderStatus.cancelled && lockedOrder.getStatus() != OrderStatus.returned) {
            throw new AppException("Chỉ có thể xác nhận hoàn tiền thủ công cho đơn hàng đã hủy hoặc đã trả hàng.", HttpStatus.BAD_REQUEST);
        }

        Payment payment = paymentRepository.findByOrderId(lockedOrder.getId())
                .orElseThrow(() -> new AppException("Không tìm thấy thông tin giao dịch thanh toán của đơn hàng #" + lockedOrder.getOrderCode(), HttpStatus.NOT_FOUND));

        if (payment.getStatus() == Payment.PaymentStatus.refunded) {
            throw new AppException("Giao dịch thanh toán của đơn hàng này đã được đánh dấu hoàn tiền trước đó.", HttpStatus.BAD_REQUEST);
        }
        if (payment.getStatus() != Payment.PaymentStatus.completed) {
            throw new AppException("Chỉ có thể hoàn tiền cho giao dịch đã thanh toán thành công (completed).", HttpStatus.BAD_REQUEST);
        }

        payment.setStatus(Payment.PaymentStatus.refunded);
        paymentRepository.save(payment);

        OrderStatusHistory history = OrderStatusHistory.builder()
                .order(lockedOrder)
                .status(lockedOrder.getStatus().getValue())
                .note("Nhân viên [" + staff.getName() + "] đã xác nhận hoàn tiền thủ công (Đối soát xong).")
                .changedBy(staff)
                .build();
        orderStatusHistoryRepository.save(history);

        orderRealtimePublisher.publishOrderChanged(lockedOrder);
        log.info("Nhân viên [{}] đã xác nhận hoàn tiền thủ công cho đơn hàng #{}", staff.getEmail(), lockedOrder.getOrderCode());
        return mapToAdminOrderDetailResponse(lockedOrder);
    }

    @Override
    @Transactional
    public void sendEInvoice(Long id) {
        Order order = orderRepository.findById(id)
                .orElseThrow(() -> new AppException("Không tìm thấy đơn hàng #" + id, HttpStatus.NOT_FOUND));

        // Chặn phát hành trùng Hóa đơn điện tử nếu đơn đã xuất trước đó
        if (Boolean.TRUE.equals(order.getEinvoiceSent())) {
            throw new AppException(
                    "Đơn hàng #" + order.getOrderCode() + " đã phát hành Hóa đơn điện tử E-Invoice trước đó.",
                    HttpStatus.CONFLICT
            );
        }

        AdminOrderDetailResponse detail = mapToAdminOrderDetailResponse(order);
        String targetEmail = detail.getCustomerEmail();
        if (targetEmail == null || targetEmail.isBlank()) {
            throw new AppException("Đơn hàng #" + detail.getOrderCode() + " không có địa chỉ email nhận hóa đơn.", HttpStatus.BAD_REQUEST);
        }

        emailService.sendEInvoiceEmail(targetEmail, detail);

        // Lưu vết đã phát hành E-Invoice xuống CSDL để khóa vĩnh viễn thao tác phát hành lại
        order.setEinvoiceSent(true);
        order.setEinvoiceSentAt(LocalDateTime.now());
        orderRepository.save(order);

        log.info("Admin đã phát hành Hóa đơn điện tử E-Invoice cho đơn hàng #{}, email: {}", detail.getOrderCode(), targetEmail);
    }

    /**
     * Xác thực tài khoản tài xế giao hàng hợp lệ (tồn tại, thuộc role GHN_SHIPPER và đang hoạt động).
     */
    private User validateAndGetActiveShipper(Long shipperId) {
        User shipper = userRepository.findById(shipperId)
                .orElseThrow(() -> new AppException("Không tìm thấy tài xế giao hàng ID #" + shipperId, HttpStatus.NOT_FOUND));
        String shipperRole = shipper.getRole() != null ? shipper.getRole().getName() : "";
        if (!"GHN_SHIPPER".equalsIgnoreCase(shipperRole)) {
            throw new AppException("Nhân viên được chọn không thuộc vai trò tài xế giao hàng (GHN_SHIPPER).", HttpStatus.BAD_REQUEST);
        }
        if (shipper.getStatus() != com.web.ap_sports.enums.UserStatus.active) {
            throw new AppException("Tài xế [" + shipper.getName() + "] hiện không ở trạng thái hoạt động.", HttpStatus.BAD_REQUEST);
        }
        return shipper;
    }

    @Override
    @Transactional
    public AdminOrderDetailResponse assignShipperToOrder(Long orderId, Long shipperId, String note, String actorEmail) {
        User actor = getUserByEmail(actorEmail);
        Order lockedOrder = orderRepository.findByIdForUpdate(orderId)
                .orElseThrow(() -> new AppException("Không tìm thấy đơn hàng ID #" + orderId, HttpStatus.NOT_FOUND));

        if (lockedOrder.getStatus() != OrderStatus.shipped) {
            throw new AppException(
                    "Chỉ được phân công tài xế khi đơn hàng đang ở trạng thái [Đã bàn giao Bưu cục - shipped].",
                    HttpStatus.BAD_REQUEST
            );
        }

        User shipper = validateAndGetActiveShipper(shipperId);
        List<Order> shipperWorkload = orderRepository.findByAssignedShipperIdAndStatusInWithAddress(
                shipper.getId(),
                List.of(OrderStatus.shipped, OrderStatus.shipping)
        );

        if (shipperWorkload != null) {
            // 1. Nếu tài xế đang chạy ngoài đường (có đơn 'shipping') -> khóa tuyệt đối, không nhận thêm đơn mới
            for (Order activeOrder : shipperWorkload) {
                if (activeOrder.getStatus() == OrderStatus.shipping) {
                    throw new AppException(
                            "Tài xế [" + shipper.getName() + "] hiện đang trên đường giao đơn #"
                                    + activeOrder.getOrderCode() + " tại ["
                                    + ShippingRouteUtils.resolveProvinceLabel(activeOrder.getShippingAddress())
                                    + "]. Vui lòng đợi tài xế giao xong chuyến hiện tại!",
                            HttpStatus.BAD_REQUEST
                    );
                }
            }

            // 2. Nếu tài xế đang giữ đơn chờ xuất bến ('shipped') -> chỉ cho gom thêm đơn cùng Tỉnh/Thành phố
            for (Order queuedOrder : shipperWorkload) {
                if (queuedOrder.getStatus() == OrderStatus.shipped
                        && !queuedOrder.getId().equals(lockedOrder.getId())
                        && !ShippingRouteUtils.isSameProvince(queuedOrder.getShippingAddress(), lockedOrder.getShippingAddress())) {
                    throw new AppException(
                            "Tài xế [" + shipper.getName() + "] đang giữ đơn chờ giao #"
                                    + queuedOrder.getOrderCode() + " tại ["
                                    + ShippingRouteUtils.resolveProvinceLabel(queuedOrder.getShippingAddress())
                                    + "], chỉ có thể gom thêm đơn cùng Tỉnh/Thành phố!",
                            HttpStatus.BAD_REQUEST
                    );
                }
            }
        }

        // Gán shipper nhưng giữ nguyên trạng thái 'shipped' để Shipper chủ động bấm xuất bến 1 lượt trên Portal 3
        lockedOrder.setAssignedShipper(shipper);
        Order savedOrder = orderRepository.save(lockedOrder);
        orderRealtimePublisher.publishOrderChanged(savedOrder);

        String historyNote = (note != null && !note.isBlank())
                ? note
                : "Điều phối GHN đã bàn giao kiện hàng cho tài xế [" + shipper.getName()
                + (shipper.getPhoneNumber() != null ? " - " + shipper.getPhoneNumber() : "")
                + "] (Chờ tài xế xác nhận xuất bến đi giao)";

        OrderStatusHistory history = OrderStatusHistory.builder()
                .order(savedOrder)
                .status(OrderStatus.shipped.getValue())
                .note(historyNote)
                .changedBy(actor)
                .build();
        orderStatusHistoryRepository.save(history);

        log.info("Điều phối [{}] đã phân công đơn #{} (giữ status shipped) cho Shipper [{}]",
                actorEmail, savedOrder.getOrderCode(), shipper.getEmail());
        return mapToAdminOrderDetailResponse(savedOrder);
    }

    @Override
    @Transactional
    public List<AdminOrderDetailResponse> batchStartDeliveryByShipper(List<Long> orderIds, String note, String shipperEmail) {
        if (orderIds == null || orderIds.isEmpty()) {
            throw new AppException("Danh sách đơn hàng xuất bến không được để trống!", HttpStatus.BAD_REQUEST);
        }

        List<Long> sortedIds = orderIds.stream()
                .filter(Objects::nonNull)
                .distinct()
                .sorted()
                .collect(Collectors.toList());
        if (sortedIds.isEmpty()) {
            throw new AppException("Danh sách mã đơn hàng không hợp lệ!", HttpStatus.BAD_REQUEST);
        }

        User currentShipper = getUserByEmail(shipperEmail);
        String shipperRole = currentShipper.getRole() != null ? currentShipper.getRole().getName() : "";
        if (!"GHN_SHIPPER".equalsIgnoreCase(shipperRole)) {
            throw new AppException("Chỉ tài xế giao hàng (GHN_SHIPPER) mới được xác nhận xuất bến đi giao!", HttpStatus.FORBIDDEN);
        }

        // Chặn Shipper xuất bến chuyến mới khi vẫn còn đơn 'shipping' đang đi giao chưa hoàn tất
        List<Order> activeShippingOrders = orderRepository.findByAssignedShipperIdAndStatusInWithAddress(
                currentShipper.getId(),
                List.of(OrderStatus.shipping)
        );
        if (activeShippingOrders != null && !activeShippingOrders.isEmpty()) {
            throw new AppException(
                    "Bạn hiện đang có " + activeShippingOrders.size()
                            + " đơn hàng đang trên đường giao. Vui lòng hoàn tất chuyến hiện tại trước khi xuất bến chuyến mới!",
                    HttpStatus.BAD_REQUEST
            );
        }

        List<Order> lockedOrders = orderRepository.findByIdInForUpdate(sortedIds);
        if (lockedOrders == null || lockedOrders.size() != sortedIds.size()) {
            throw new AppException("Một hoặc nhiều đơn hàng không tồn tại trong hệ thống.", HttpStatus.NOT_FOUND);
        }

        ShippingAddress batchAnchorAddress = lockedOrders.get(0).getShippingAddress();
        for (Order order : lockedOrders) {
            if (order.getStatus() != OrderStatus.shipped) {
                throw new AppException(
                        "Đơn hàng #" + order.getOrderCode() + " không ở trạng thái chờ xuất bến (shipped).",
                        HttpStatus.BAD_REQUEST
                );
            }
            if (order.getAssignedShipper() == null || !order.getAssignedShipper().getId().equals(currentShipper.getId())) {
                throw new AppException(
                        "Bạn không có quyền xuất bến đơn hàng #" + order.getOrderCode() + " vì đơn này không được phân công cho bạn!",
                        HttpStatus.FORBIDDEN
                );
            }
            if (!ShippingRouteUtils.isSameProvince(batchAnchorAddress, order.getShippingAddress())) {
                throw new AppException(
                        "Tất cả các đơn hàng xuất bến trong cùng một lượt phải nằm trong cùng Tỉnh/Thành phố!",
                        HttpStatus.BAD_REQUEST
                );
            }
        }

        String provinceLabel = ShippingRouteUtils.resolveProvinceLabel(batchAnchorAddress);
        String historyNote = (note != null && !note.isBlank())
                ? note
                : "Tài xế [" + currentShipper.getName() + "] đã nhận kiện hàng và bắt đầu đi giao chuyến tại ["
                + provinceLabel + "] (" + lockedOrders.size() + " đơn)";

        List<AdminOrderDetailResponse> responses = new ArrayList<>();
        for (Order order : lockedOrders) {
            String oldStatusStr = order.getStatus().getValue();
            order.setStatus(OrderStatus.shipping);
            Order savedOrder = orderRepository.save(order);
            orderRealtimePublisher.publishOrderChanged(savedOrder);

            OrderStatusHistory history = OrderStatusHistory.builder()
                    .order(savedOrder)
                    .status(OrderStatus.shipping.getValue())
                    .note(historyNote)
                    .changedBy(currentShipper)
                    .build();
            orderStatusHistoryRepository.save(history);

            eventPublisher.publishEvent(OrderStatusChangedEvent.builder()
                    .orderId(savedOrder.getId())
                    .orderCode(savedOrder.getOrderCode())
                    .oldStatus(oldStatusStr)
                    .newStatus(OrderStatus.shipping.getValue())
                    .customerId(savedOrder.getUser() != null ? savedOrder.getUser().getId() : null)
                    .adminId(currentShipper.getId())
                    .build());

            responses.add(mapToAdminOrderDetailResponse(savedOrder));
        }

        log.info("Shipper [{}] đã xuất bến 1 lượt {} đơn tại [{}]", shipperEmail, responses.size(), provinceLabel);
        return responses;
    }

    @Override
    @Transactional
    public AdminOrderDetailResponse returnOrderToStation(Long orderId, String reason, String actorEmail) {
        if (reason == null || reason.isBlank()) {
            throw new AppException("Vui lòng nhập lý do sự cố khi bàn giao đơn về trạm!", HttpStatus.BAD_REQUEST);
        }

        User actor = getUserByEmail(actorEmail);
        String actorRole = actor.getRole() != null ? actor.getRole().getName() : "";
        if (!"GHN_SHIPPER".equalsIgnoreCase(actorRole)
                && !"GHN_STATION".equalsIgnoreCase(actorRole)
                && !"ADMIN".equalsIgnoreCase(actorRole)) {
            throw new AppException("Bạn không có quyền báo sự cố trả đơn về trạm!", HttpStatus.FORBIDDEN);
        }

        Order lockedOrder = orderRepository.findByIdForUpdate(orderId)
                .orElseThrow(() -> new AppException("Không tìm thấy đơn hàng ID #" + orderId, HttpStatus.NOT_FOUND));

        if (lockedOrder.getStatus() != OrderStatus.shipping) {
            throw new AppException(
                    "Chỉ đơn hàng đang trên đường giao (shipping) mới có thể báo sự cố trả về trạm!",
                    HttpStatus.BAD_REQUEST
            );
        }

        // Chống IDOR: Tài xế chỉ được báo sự cố trả về trạm cho đơn đang gắn với chính mình
        if ("GHN_SHIPPER".equalsIgnoreCase(actorRole)) {
            if (lockedOrder.getAssignedShipper() == null
                    || !lockedOrder.getAssignedShipper().getId().equals(actor.getId())) {
                throw new AppException(
                        "Bạn không có quyền trả đơn hàng #" + lockedOrder.getOrderCode() + " về trạm vì đơn này không thuộc phụ trách của bạn!",
                        HttpStatus.FORBIDDEN
                );
            }
        }

        String previousShipperName = lockedOrder.getAssignedShipper() != null
                ? lockedOrder.getAssignedShipper().getName()
                : null;
        String oldStatusStr = lockedOrder.getStatus().getValue();

        // Đưa đơn về trạng thái chờ tại trạm ('shipped') và gỡ tài xế cũ để giải phóng tuyến + cho phép Portal 2 gán lại người mới
        lockedOrder.setStatus(OrderStatus.shipped);
        lockedOrder.setAssignedShipper(null);
        Order savedOrder = orderRepository.save(lockedOrder);
        orderRealtimePublisher.publishOrderChanged(savedOrder);

        String historyNote = "[Sự cố vận chuyển - Trả về trạm] "
                + (previousShipperName != null ? "Tài xế " + previousShipperName + " bàn giao lại trạm để điều phối xe khác. " : "")
                + "Lý do: " + reason.trim();

        OrderStatusHistory history = OrderStatusHistory.builder()
                .order(savedOrder)
                .status(OrderStatus.shipped.getValue())
                .note(historyNote)
                .changedBy(actor)
                .build();
        orderStatusHistoryRepository.save(history);

        eventPublisher.publishEvent(OrderStatusChangedEvent.builder()
                .orderId(savedOrder.getId())
                .orderCode(savedOrder.getOrderCode())
                .oldStatus(oldStatusStr)
                .newStatus(OrderStatus.shipped.getValue())
                .customerId(savedOrder.getUser() != null ? savedOrder.getUser().getId() : null)
                .adminId(actor.getId())
                .build());

        log.info("Đơn #{} đã được [{}] báo sự cố bàn giao về trạm (shipped). Lý do: {}",
                savedOrder.getOrderCode(), actorEmail, reason.trim());
        return mapToAdminOrderDetailResponse(savedOrder);
    }

    @Override
    @Transactional(readOnly = true)
    public List<Map<String, Object>> getAvailableShippersForOrder(Long orderId) {
        Order targetOrder = orderId != null ? orderRepository.findById(orderId).orElse(null) : null;
        ShippingAddress targetAddress = targetOrder != null ? targetOrder.getShippingAddress() : null;
        String targetProvince = ShippingRouteUtils.resolveProvinceLabel(targetAddress);

        List<User> shippers = userRepository.findActiveUsersByRoles(List.of("GHN_SHIPPER"));
        List<Order> allAssignedOrders = orderRepository.findByAssignedShipperIsNotNullAndStatusInWithAddress(
                List.of(OrderStatus.shipped, OrderStatus.shipping)
        );

        Map<Long, List<Order>> ordersByShipper = allAssignedOrders == null
                ? Collections.emptyMap()
                : allAssignedOrders.stream()
                        .filter(o -> o.getAssignedShipper() != null)
                        .collect(Collectors.groupingBy(o -> o.getAssignedShipper().getId()));

        List<Map<String, Object>> result = new ArrayList<>();
        for (User shipper : shippers) {
            List<Order> shipperOrders = ordersByShipper.getOrDefault(shipper.getId(), Collections.emptyList());
            List<Order> activeShippingOrders = new ArrayList<>();
            List<Order> queuedShippedOrders = new ArrayList<>();
            Set<String> activeCities = new LinkedHashSet<>();
            Order conflictingQueuedOrder = null;

            for (Order o : shipperOrders) {
                if (o.getStatus() == OrderStatus.shipping) {
                    activeShippingOrders.add(o);
                    activeCities.add(ShippingRouteUtils.resolveProvinceLabel(o.getShippingAddress()));
                } else if (o.getStatus() == OrderStatus.shipped) {
                    if (targetOrder != null && o.getId().equals(targetOrder.getId())) {
                        continue;
                    }
                    queuedShippedOrders.add(o);
                    activeCities.add(ShippingRouteUtils.resolveProvinceLabel(o.getShippingAddress()));
                    if (targetAddress != null
                            && !ShippingRouteUtils.isSameProvince(o.getShippingAddress(), targetAddress)) {
                        conflictingQueuedOrder = o;
                    }
                }
            }

            boolean isOnRoute = !activeShippingOrders.isEmpty();
            boolean isAvailable;
            String routeStatus;
            String conflictReason = null;

            if (isOnRoute) {
                isAvailable = false;
                routeStatus = "BUSY_ON_ROUTE";
                conflictReason = "Đang trên đường giao " + activeShippingOrders.size() + " đơn tại "
                        + String.join(", ", activeCities) + ". Chờ giao xong mới nhận thêm đơn mới.";
            } else if (queuedShippedOrders.isEmpty()) {
                isAvailable = true;
                routeStatus = "FREE";
            } else if (conflictingQueuedOrder == null) {
                isAvailable = true;
                routeStatus = "SAME_PROVINCE";
            } else {
                isAvailable = false;
                routeStatus = "BUSY_OTHER_PROVINCE";
                String queuedCity = ShippingRouteUtils.resolveProvinceLabel(conflictingQueuedOrder.getShippingAddress());
                conflictReason = "Đang chờ gom " + queuedShippedOrders.size() + " đơn tại " + queuedCity
                        + " (khác tuyến " + targetProvince + ")";
            }

            Map<String, Object> item = new HashMap<>();
            item.put("id", shipper.getId());
            item.put("name", shipper.getName());
            item.put("phoneNumber", shipper.getPhoneNumber());
            item.put("email", shipper.getEmail());
            item.put("activeShippingCount", activeShippingOrders.size());
            item.put("queuedShippedCount", queuedShippedOrders.size());
            item.put("activeShippingCities", new ArrayList<>(activeCities));
            item.put("available", isAvailable);
            item.put("routeStatus", routeStatus);
            item.put("conflictReason", conflictReason);
            result.add(item);
        }

        // Ưu tiên xếp tài xế khả dụng & ít đơn chờ lên đầu danh sách chọn
        result.sort((a, b) -> {
            boolean availA = Boolean.TRUE.equals(a.get("available"));
            boolean availB = Boolean.TRUE.equals(b.get("available"));
            if (availA != availB) {
                return availA ? -1 : 1;
            }
            int totalA = (int) a.get("activeShippingCount") + (int) a.get("queuedShippedCount");
            int totalB = (int) b.get("activeShippingCount") + (int) b.get("queuedShippedCount");
            return Integer.compare(totalA, totalB);
        });
        return result;
    }

    @Override
    @Transactional(readOnly = true)
    public Page<AdminOrderDetailResponse> getLogisticsOrderHistory(
            List<OrderStatus> statuses,
            Long assignedShipperId,
            int page,
            int size
    ) {
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.min(50, Math.max(1, size)));
        Page<Order> orderPage = assignedShipperId != null
                ? orderRepository.findByAssignedShipperIdAndStatusInOrderByUpdatedAtDesc(assignedShipperId, statuses, pageable)
                : orderRepository.findByStatusInOrderByUpdatedAtDesc(statuses, pageable);
        return orderPage.map(this::mapToAdminOrderDetailResponse);
    }


    private Specification<Order> buildSpecification(AdminOrderFilterRequest filter) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            // 1. Keyword search (mã đơn, tên khách, email, sđt)
            if (filter.getKeyword() != null && !filter.getKeyword().isBlank()) {
                String kw = "%" + filter.getKeyword().trim().toLowerCase() + "%";
                Join<Order, User> userJoin = root.join("user", JoinType.LEFT);
                Join<Order, ShippingAddress> addrJoin = root.join("shippingAddress", JoinType.LEFT);

                Predicate pOrderCode = cb.like(cb.lower(root.get("orderCode")), kw);
                Predicate pUserName = cb.like(cb.lower(userJoin.get("name")), kw);
                Predicate pUserEmail = cb.like(cb.lower(userJoin.get("email")), kw);
                Predicate pAddrName = cb.like(cb.lower(addrJoin.get("fullName")), kw);
                Predicate pAddrPhone = cb.like(cb.lower(addrJoin.get("phone")), kw);

                predicates.add(cb.or(pOrderCode, pUserName, pUserEmail, pAddrName, pAddrPhone));
            }

            // 2. Filter theo status
            if (filter.getStatus() != null && !filter.getStatus().isBlank() && !"ALL".equalsIgnoreCase(filter.getStatus().trim())) {
                predicates.add(cb.equal(cb.lower(root.get("status")), filter.getStatus().trim().toLowerCase()));
            }

            // 3. Filter theo khoảng giá finalAmount
            if (filter.getMinPrice() != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("finalAmount"), filter.getMinPrice()));
            }
            if (filter.getMaxPrice() != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("finalAmount"), filter.getMaxPrice()));
            }

            // 4. Filter theo khoảng ngày tạo createdAt
            if (filter.getStartDate() != null && !filter.getStartDate().isBlank()) {
                LocalDateTime start = parseDateTime(filter.getStartDate().trim(), true);
                if (start != null) {
                    predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), start));
                }
            }
            if (filter.getEndDate() != null && !filter.getEndDate().isBlank()) {
                LocalDateTime end = parseDateTime(filter.getEndDate().trim(), false);
                if (end != null) {
                    predicates.add(cb.lessThanOrEqualTo(root.get("createdAt"), end));
                }
            }

            // 5. Filter theo tài xế giao hàng được phân công
            if (filter.getAssignedShipperId() != null) {
                predicates.add(cb.equal(root.get("assignedShipper").get("id"), filter.getAssignedShipperId()));
            }

            // 6. Filter theo phương thức thanh toán & trạng thái thanh toán (Subquery bảng payments)
            OrderPaymentSpecificationHelper.buildPaymentPredicate(
                    root,
                    query,
                    cb,
                    filter.getPaymentMethod(),
                    filter.getPaymentStatus()
            ).ifPresent(predicates::add);

            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }

    private LocalDateTime parseDateTime(String text, boolean isStart) {
        try {
            if (text.contains("T")) {
                text = text.replace("T", " ");
            }
            if (text.length() == 10) {
                LocalDate date = LocalDate.parse(text, DateTimeFormatter.ofPattern("yyyy-MM-dd"));
                return isStart ? date.atStartOfDay() : date.atTime(LocalTime.MAX);
            }
            return LocalDateTime.parse(text, DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss"));
        } catch (Exception e) {
            return null;
        }
    }

    /**
     * Kiểm tra điều kiện thanh toán trước khi cho phép Admin/Staff duyệt đơn:
     * Nếu đơn sử dụng VNPay thì bắt buộc giao dịch thanh toán phải ở trạng thái completed.
     */
    private void validateVnPayPaidBeforeConfirm(Order order) {
        paymentRepository.findByOrderId(order.getId()).ifPresent(payment -> {
            if (payment.getPaymentMethod() == Payment.PaymentMethod.vnpay
                    && payment.getStatus() != Payment.PaymentStatus.completed) {
                throw new AppException(
                        "Đơn hàng #" + order.getOrderCode() + " thanh toán qua VNPay chưa hoàn tất thanh toán, không thể xác nhận duyệt đơn.",
                        HttpStatus.BAD_REQUEST
                );
            }
        });
    }

    private User getUserByEmail(String email) {
        if (email == null || email.isBlank()) {
            throw new AppException("Email người thao tác không hợp lệ (null hoặc rỗng).", HttpStatus.BAD_REQUEST);
        }
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new AppException("Không tìm thấy người thao tác với email: " + email, HttpStatus.NOT_FOUND));
    }

    private AdminOrderDetailResponse mapToAdminOrderDetailResponse(Order order) {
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

        List<OrderItem> orderItems = orderItemRepository.findByOrderId(order.getId());
        List<OrderItemResponse> itemResps = (orderItems != null ? orderItems : Collections.<OrderItem>emptyList()).stream().map(item -> {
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
                    .productId(item.getProduct() != null ? item.getProduct().getId() : null)
                    .productName(item.getProduct() != null ? item.getProduct().getName() : "Sản phẩm")
                    .productSlug(item.getProduct() != null ? item.getProduct().getSlug() : "")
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
                    .build();
        }).collect(Collectors.toList());

        Payment payment = paymentRepository.findByOrderId(order.getId()).orElse(null);
        String pMethod = payment != null && payment.getPaymentMethod() != null
                ? payment.getPaymentMethod().name().toUpperCase()
                : "COD";
        String pStatus = payment != null && payment.getStatus() != null
                ? payment.getStatus().name().toLowerCase()
                : "pending";

        UserResponse staffResp = null;
        if (order.getProcessedByStaff() != null) {
            User s = order.getProcessedByStaff();
            staffResp = UserResponse.builder()
                    .id(s.getId())
                    .name(s.getName())
                    .email(s.getEmail())
                    .avatar(s.getAvatar())
                    .roleName(s.getRole() != null ? s.getRole().getName() : "")
                    .build();
        }

        List<OrderStatusHistory> histories = orderStatusHistoryRepository.findByOrderIdOrderByCreatedAtDesc(order.getId());
        List<OrderStatusHistoryResponse> historyResps = (histories != null ? histories : Collections.<OrderStatusHistory>emptyList()).stream().map(h -> {
            User cb = h.getChangedBy();
            return OrderStatusHistoryResponse.builder()
                    .id(h.getId())
                    .status(h.getStatus())
                    .note(h.getNote())
                    .changedByUserId(cb != null ? cb.getId() : null)
                    .changedByName(cb != null ? cb.getName() : "Hệ thống")
                    .changedByEmail(cb != null ? cb.getEmail() : null)
                    .changedByRole(cb != null && cb.getRole() != null ? cb.getRole().getName() : "")
                    .createdAt(h.getCreatedAt())
                    .build();
        }).collect(Collectors.toList());

        // Shipper simulation GPS points for map embedding & React Native mobile app
        Double stationLat = order.getGhnStationLatitude() != null ? order.getGhnStationLatitude() : 10.7769;
        Double stationLng = order.getGhnStationLongitude() != null ? order.getGhnStationLongitude() : 106.7009;
        
        // Lấy chính xác tọa độ GPS địa chỉ người nhận riêng của khách hàng đã đặt đơn
        Double destLat = order.getGpsLatitude() != null ? order.getGpsLatitude() :
                (order.getShippingAddress() != null && order.getShippingAddress().getLatitude() != null ? order.getShippingAddress().getLatitude() :
                (order.getGhnStationLatitude() != null ? order.getGhnStationLatitude() : 10.03054));
        Double destLng = order.getGpsLongitude() != null ? order.getGpsLongitude() :
                (order.getShippingAddress() != null && order.getShippingAddress().getLongitude() != null ? order.getShippingAddress().getLongitude() :
                (order.getGhnStationLongitude() != null ? order.getGhnStationLongitude() : 105.78280));

        Double shipperLat = stationLat + (destLat - stationLat) * 0.6;
        Double shipperLng = stationLng + (destLng - stationLng) * 0.6;

        UserResponse assignedShipperResp = null;
        String sName = null;
        String sPhone = null;
        if (order.getAssignedShipper() != null) {
            User ash = order.getAssignedShipper();
            sName = ash.getName();
            if (ash.getPhoneNumber() != null && !ash.getPhoneNumber().isBlank()) {
                sPhone = ash.getPhoneNumber();
            }
            assignedShipperResp = UserResponse.builder()
                    .id(ash.getId())
                    .name(ash.getName())
                    .email(ash.getEmail())
                    .avatar(ash.getAvatar())
                    .roleName(ash.getRole() != null ? ash.getRole().getName() : "")
                    .build();
        }

        LocalDateTime resolvedDeliveredAt = order.getDeliveredAt();
        if (resolvedDeliveredAt == null && histories != null) {
            resolvedDeliveredAt = histories.stream()
                    .filter(h -> OrderStatus.delivered.getValue().equalsIgnoreCase(h.getStatus()))
                    .map(OrderStatusHistory::getCreatedAt)
                    .filter(Objects::nonNull)
                    .findFirst()
                    .orElse(null);
        }

        return AdminOrderDetailResponse.builder()
                .id(order.getId())
                .orderCode(order.getOrderCode())
                .totalPrice(order.getTotalPrice())
                .shippingFee(order.getShippingFee())
                .discountAmount(order.getDiscountAmount())
                .finalAmount(order.getFinalAmount())
                .status(order.getStatus() != null ? order.getStatus().getValue() : OrderStatus.pending.getValue())
                .paymentMethod(pMethod)
                .paymentStatus(pStatus)
                .couponCode(order.getCoupon() != null ? order.getCoupon().getCode() : null)
                .couponName(order.getCoupon() != null ? order.getCoupon().getName() : null)
                .userId(order.getUser() != null ? order.getUser().getId() : null)
                .customerName(order.getUser() != null ? order.getUser().getName() : "Khách hàng")
                .customerEmail(order.getUser() != null ? order.getUser().getEmail() : "")
                .customerPhone(order.getShippingAddress() != null ? order.getShippingAddress().getPhone() : (order.getUser() != null ? order.getUser().getPhoneNumber() : ""))
                .processedByStaff(staffResp)
                .assignedShipper(assignedShipperResp)
                .shippingAddress(addressResp)
                .trackingCode(order.getTrackingCode())
                .shippingProvider(order.getShippingProvider())
                .gpsLatitude(destLat)
                .gpsLongitude(destLng)
                .ghnStationId(order.getGhnStationId())
                .ghnStationName(order.getGhnStationName())
                .ghnStationAddress(order.getGhnStationAddress())
                .ghnStationLatitude(stationLat)
                .ghnStationLongitude(stationLng)
                .shipperCurrentLatitude(shipperLat)
                .shipperCurrentLongitude(shipperLng)
                .shipperName(sName)
                .shipperPhone(sPhone)
                .note(order.getNote())
                .packVerified(Boolean.TRUE.equals(order.getPackVerified()))
                .packedByName(order.getPackedBy() != null ? order.getPackedBy().getName() : null)
                .packedAt(order.getPackedAt())
                .einvoiceSent(Boolean.TRUE.equals(order.getEinvoiceSent()))
                .einvoiceSentAt(order.getEinvoiceSentAt())
                .stockReleased(order.isStockReleased())
                .returnInspectionResult(order.getReturnInspectionResult())
                .returnInspectedAt(order.getReturnInspectedAt())
                .returnInspectedByName(order.getReturnInspectedBy() != null ? order.getReturnInspectedBy().getName() : null)
                .items(itemResps)
                .statusHistories(historyResps)
                .deliveredAt(resolvedDeliveredAt)
                .createdAt(order.getCreatedAt())
                .updatedAt(order.getUpdatedAt())
                .build();
    }
}
