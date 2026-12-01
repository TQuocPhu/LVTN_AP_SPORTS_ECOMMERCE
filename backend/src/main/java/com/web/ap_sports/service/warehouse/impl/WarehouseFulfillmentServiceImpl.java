package com.web.ap_sports.service.warehouse.impl;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.web.ap_sports.dto.request.warehouse.RestockReturnedOrderRequest;
import com.web.ap_sports.dto.request.warehouse.VerifyOrderPackRequest;
import com.web.ap_sports.dto.response.admin.AdminOrderDetailResponse;
import com.web.ap_sports.entity.*;
import com.web.ap_sports.enums.NotificationActionType;
import com.web.ap_sports.enums.OrderStatus;
import com.web.ap_sports.exception.AppException;
import com.web.ap_sports.repository.*;
import com.web.ap_sports.service.admin.AdminOrderService;
import com.web.ap_sports.service.common.NotificationService;
import com.web.ap_sports.service.common.OrderInventoryService;
import com.web.ap_sports.service.common.OrderRealtimePublisher;
import com.web.ap_sports.service.warehouse.WarehouseFulfillmentService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Triển khai nghiệp vụ kiểm đếm Barcode, đóng gói xuất kho và kiểm hàng hoàn nhập kho (WMS Fulfillment).
 */
@Service
@Slf4j
public class WarehouseFulfillmentServiceImpl implements WarehouseFulfillmentService {

    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final OrderStatusHistoryRepository orderStatusHistoryRepository;
    private final UserRepository userRepository;
    private final AdminOrderService adminOrderService;
    private final NotificationService notificationService;
    private final ObjectMapper objectMapper;
    private final InventoryTransactionRepository inventoryTransactionRepository;
    private final OrderRealtimePublisher orderRealtimePublisher;
    private final OrderInventoryService orderInventoryService;

    @Autowired
    public WarehouseFulfillmentServiceImpl(
            OrderRepository orderRepository,
            OrderItemRepository orderItemRepository,
            OrderStatusHistoryRepository orderStatusHistoryRepository,
            UserRepository userRepository,
            AdminOrderService adminOrderService,
            NotificationService notificationService,
            ObjectMapper objectMapper,
            InventoryTransactionRepository inventoryTransactionRepository,
            OrderRealtimePublisher orderRealtimePublisher,
            OrderInventoryService orderInventoryService
    ) {
        this.orderRepository = orderRepository;
        this.orderItemRepository = orderItemRepository;
        this.orderStatusHistoryRepository = orderStatusHistoryRepository;
        this.userRepository = userRepository;
        this.adminOrderService = adminOrderService;
        this.notificationService = notificationService;
        this.objectMapper = objectMapper;
        this.inventoryTransactionRepository = inventoryTransactionRepository;
        this.orderRealtimePublisher = orderRealtimePublisher;
        this.orderInventoryService = orderInventoryService;
    }

    /**
     * Constructor tương thích ngược cho các unit test khởi tạo 9 tham số.
     */
    public WarehouseFulfillmentServiceImpl(
            OrderRepository orderRepository,
            OrderItemRepository orderItemRepository,
            OrderStatusHistoryRepository orderStatusHistoryRepository,
            UserRepository userRepository,
            AdminOrderService adminOrderService,
            NotificationService notificationService,
            ObjectMapper objectMapper,
            InventoryTransactionRepository inventoryTransactionRepository,
            OrderRealtimePublisher orderRealtimePublisher
    ) {
        this(
                orderRepository,
                orderItemRepository,
                orderStatusHistoryRepository,
                userRepository,
                adminOrderService,
                notificationService,
                objectMapper,
                inventoryTransactionRepository,
                orderRealtimePublisher,
                null
        );
    }

    @Override
    @Transactional
    public AdminOrderDetailResponse verifyOrderPack(Long orderId, VerifyOrderPackRequest request, String staffEmail) {
        User staff = userRepository.findByEmail(staffEmail)
                .orElseThrow(() -> new AppException("Nhân viên/Thủ kho không tồn tại", HttpStatus.NOT_FOUND));

        String staffRole = staff.getRole() != null ? staff.getRole().getName() : "";
        if ("STAFF".equals(staffRole)) {
            throw new AppException("Nhân viên bán hàng (STAFF) không có quyền thực hiện kiểm đếm và đóng gói xuất kho. Nghiệp vụ này chỉ dành cho Thủ kho và Quản trị viên!", HttpStatus.FORBIDDEN);
        }

        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new AppException("Không tìm thấy đơn hàng ID #" + orderId, HttpStatus.NOT_FOUND));

        if (order.getStatus() == OrderStatus.cancelled || order.getStatus() == OrderStatus.payment_failed) {
            throw new AppException("Đơn hàng đã bị hủy, không thể đóng gói xuất kho", HttpStatus.BAD_REQUEST);
        }

        if (Boolean.TRUE.equals(order.getPackVerified())) {
            throw new AppException("Đơn hàng #" + order.getOrderCode() + " đã được kiểm đếm barcode và xuất kho niêm phong trước đó. Nghiệp vụ đóng gói đã hoàn tất, không được phép thao tác lại!", HttpStatus.BAD_REQUEST);
        }

        if (order.getStatus() != OrderStatus.confirmed) {
            throw new AppException("Chỉ có thể kiểm đếm đóng gói cho đơn hàng ở trạng thái Đã Duyệt (confirmed)", HttpStatus.BAD_REQUEST);
        }

        List<OrderItem> orderItems = orderItemRepository.findByOrderId(orderId);
        if (orderItems == null || orderItems.isEmpty()) {
            throw new AppException("Đơn hàng không có mặt hàng nào để kiểm đếm", HttpStatus.BAD_REQUEST);
        }

        // Tạo Map số lượng đã quét theo variantId
        Map<Long, Integer> scannedMap = new HashMap<>();
        if (request.getScannedItems() != null) {
            for (VerifyOrderPackRequest.ScannedItem item : request.getScannedItems()) {
                if (item.getVariantId() != null && item.getScannedQuantity() != null) {
                    scannedMap.put(
                            item.getVariantId(),
                            scannedMap.getOrDefault(item.getVariantId(), 0) + item.getScannedQuantity()
                    );
                }
            }
        }

        // Kiểm tra khớp 100% từng dòng sản phẩm
        for (OrderItem item : orderItems) {
            Long vId = item.getVariant() != null ? item.getVariant().getId() : null;
            int required = item.getQuantity();
            int scanned = vId != null ? scannedMap.getOrDefault(vId, 0) : 0;

            String pName = item.getProduct() != null ? item.getProduct().getName() : "Sản phẩm";
            String sku = item.getVariant() != null ? item.getVariant().getSku() : "";

            if (scanned != required) {
                throw new AppException(
                        "Kiểm đếm Barcode chưa đủ 100%: Sản phẩm [" + pName + " - SKU: " + sku + "] yêu cầu " + required + " sản phẩm, nhưng thực tế mới quét được " + scanned + " sản phẩm.",
                        HttpStatus.BAD_REQUEST
                );
            }
        }

        // Cập nhật trạng thái đã kiểm đếm thành công
        order.setPackVerified(true);
        order.setPackedBy(staff);
        order.setPackedAt(LocalDateTime.now());
        Order savedOrder = orderRepository.save(order);
        orderRealtimePublisher.publishOrderChanged(savedOrder);

        // Tự động ghi nhận phiếu xuất kho (Inventory Transaction EXPORT) vào Nhật ký giao dịch kho
        String exportTicketCode = "PXK-DH-" + savedOrder.getOrderCode();
        String customerName = savedOrder.getShippingAddress() != null && savedOrder.getShippingAddress().getFullName() != null
                ? savedOrder.getShippingAddress().getFullName()
                : (savedOrder.getUser() != null ? savedOrder.getUser().getName() : "Khách hàng");

        for (OrderItem item : orderItems) {
            if (item.getVariant() != null) {
                java.math.BigDecimal unitCost = item.getVariant().getCostPrice() != null
                        ? item.getVariant().getCostPrice()
                        : item.getPrice();

                InventoryTransaction exportTx = InventoryTransaction.builder()
                        .code(exportTicketCode)
                        .variant(item.getVariant())
                        .supplier(null)
                        .type(InventoryTransaction.TransactionType.EXPORT)
                        .quantity(item.getQuantity())
                        .unitCost(unitCost)
                        .note("Xuất kho đóng gói đơn hàng #" + savedOrder.getOrderCode() + " - Khách hàng: " + customerName)
                        .createdBy(staff)
                        .build();

                inventoryTransactionRepository.save(exportTx);
            }
        }
        log.info("📦 Đã tự động tạo phiếu xuất kho [{}] cho đơn hàng #{}", exportTicketCode, savedOrder.getOrderCode());

        // Ghi log lịch sử đóng gói
        String historyNote = "Thủ kho [" + staff.getName() + "] đã kiểm đếm Barcode 100% và đóng gói niêm phong thành công.";
        if (request.getNote() != null && !request.getNote().isBlank()) {
            historyNote += " Ghi chú: " + request.getNote().trim();
        }

        OrderStatusHistory history = OrderStatusHistory.builder()
                .order(savedOrder)
                .status(savedOrder.getStatus() != null ? savedOrder.getStatus().getValue() : OrderStatus.confirmed.getValue())
                .note(historyNote)
                .changedBy(staff)
                .build();
        orderStatusHistoryRepository.save(history);

        log.info("✅ Đơn hàng #{} đã được kiểm đếm Barcode 100% và niêm phong bởi thủ kho [{}]",
                savedOrder.getOrderCode(), staff.getEmail());

        // Bắn WebSocket thông báo tới Admin & Nhân viên bán hàng
        try {
            Map<String, Object> payloadMap = new HashMap<>();
            payloadMap.put("orderCode", savedOrder.getOrderCode());
            payloadMap.put("staffName", staff.getName());
            payloadMap.put("content", "Đơn hàng #" + savedOrder.getOrderCode() + " đã được bộ phận kho kiểm đếm Barcode 100% và đóng gói niêm phong.");

            String payloadJson = objectMapper.writeValueAsString(payloadMap);
            notificationService.sendToInternalUsers(
                    List.of("ADMIN", "STAFF", "WAREHOUSE_MANAGER"),
                    staff.getId(),
                    NotificationActionType.ORDER_PACKED,
                    "/admin/orders",
                    payloadJson
            );
        } catch (Exception ex) {
            log.warn("Lỗi khi bắn WebSocket thông báo ORDER_PACKED: {}", ex.getMessage());
        }

        return adminOrderService.getAdminOrderById(savedOrder.getId());
    }

    @Override
    @Transactional(readOnly = true)
    public List<AdminOrderDetailResponse> getOrdersPendingPacking() {
        // Tìm các đơn hàng confirmed và chưa được packVerified (hoặc processing chưa pack)
        List<Order> orders = orderRepository.findAll().stream()
                .filter(o -> (o.getStatus() == OrderStatus.confirmed || o.getStatus() == OrderStatus.processing)
                        && !Boolean.TRUE.equals(o.getPackVerified()))
                .sorted(Comparator.comparing(Order::getCreatedAt))
                .collect(Collectors.toList());

        return orders.stream()
                .map(o -> adminOrderService.getAdminOrderById(o.getId()))
                .collect(Collectors.toList());
    }

    @Override
    @Transactional(readOnly = true)
    public List<AdminOrderDetailResponse> getPendingReturnRestockOrders() {
        List<Order> orders = orderRepository
                .findByStatusAndStockReleasedFalseAndReturnInspectionResultIsNullOrderByUpdatedAtDesc(OrderStatus.returned);
        if (orders == null || orders.isEmpty()) {
            return Collections.emptyList();
        }
        return orders.stream()
                .map(o -> adminOrderService.getAdminOrderById(o.getId()))
                .collect(Collectors.toList());
    }

    @Override
    @Transactional
    public AdminOrderDetailResponse processReturnInspection(Long orderId, RestockReturnedOrderRequest request, String staffEmail) {
        User staff = userRepository.findByEmail(staffEmail)
                .orElseThrow(() -> new AppException("Nhân viên/Thủ kho không tồn tại", HttpStatus.NOT_FOUND));

        String staffRole = staff.getRole() != null ? staff.getRole().getName() : "";
        if ("STAFF".equalsIgnoreCase(staffRole)) {
            throw new AppException(
                    "Nhân viên bán hàng (STAFF) không có quyền kiểm hàng hoàn và nhập lại tồn kho. Nghiệp vụ này chỉ dành cho Thủ kho và Quản trị viên!",
                    HttpStatus.FORBIDDEN
            );
        }

        String decision = request.getDecision() == null ? "" : request.getDecision().trim().toUpperCase(Locale.ROOT);
        if (!"RESTOCKED".equals(decision) && !"DAMAGED".equals(decision)) {
            throw new AppException("Kết quả kiểm hàng hoàn không hợp lệ (chỉ chấp nhận RESTOCKED hoặc DAMAGED).", HttpStatus.BAD_REQUEST);
        }

        String cleanNote = request.getNote() != null ? request.getNote().trim() : "";
        if ("DAMAGED".equals(decision) && cleanNote.isEmpty()) {
            throw new AppException("Vui lòng nhập lý do/tình trạng lỗi khi đánh dấu hàng hỏng (không nhập lại kho)!", HttpStatus.BAD_REQUEST);
        }

        Order lockedOrder = orderRepository.findByIdForUpdate(orderId)
                .orElseThrow(() -> new AppException("Không tìm thấy đơn hàng ID #" + orderId, HttpStatus.NOT_FOUND));

        if (lockedOrder.getStatus() != OrderStatus.returned) {
            throw new AppException("Chỉ có thể kiểm hàng và nhập lại kho đối với đơn hàng đang ở trạng thái Đã Trả Hàng (returned).", HttpStatus.BAD_REQUEST);
        }

        if (lockedOrder.getReturnInspectionResult() != null || lockedOrder.isStockReleased()) {
            throw new AppException(
                    "Đơn hàng #" + lockedOrder.getOrderCode() + " đã được bộ phận kho kiểm tra và xử lý hàng hoàn trước đó!",
                    HttpStatus.BAD_REQUEST
            );
        }

        String historyNote;
        if ("RESTOCKED".equals(decision)) {
            // Cộng lại tồn kho sản phẩm, biến thể, hoàn lượt dùng mã giảm giá và bật stockReleased = true
            if (orderInventoryService != null) {
                orderInventoryService.releaseOrderResources(lockedOrder, false);
            } else {
                lockedOrder.setStockReleased(true);
            }

            lockedOrder.setReturnInspectionResult("RESTOCKED");
            lockedOrder.setReturnInspectedAt(LocalDateTime.now());
            lockedOrder.setReturnInspectedBy(staff);
            Order savedOrder = orderRepository.save(lockedOrder);

            // Ghi phiếu nhập kho hàng hoàn (IMPORT PNK-TH-...) đối xứng với phiếu xuất kho đóng gói PXK-DH-...
            String importTicketCode = "PNK-TH-" + savedOrder.getOrderCode();
            List<OrderItem> orderItems = orderItemRepository.findByOrderId(savedOrder.getId());
            if (orderItems != null) {
                for (OrderItem item : orderItems) {
                    if (item.getVariant() != null) {
                        java.math.BigDecimal unitCost = item.getVariant().getCostPrice() != null
                                ? item.getVariant().getCostPrice()
                                : item.getPrice();

                        InventoryTransaction importTx = InventoryTransaction.builder()
                                .code(importTicketCode)
                                .variant(item.getVariant())
                                .supplier(null)
                                .type(InventoryTransaction.TransactionType.IMPORT)
                                .quantity(item.getQuantity())
                                .unitCost(unitCost)
                                .note("Nhập lại kho từ đơn trả hàng #" + savedOrder.getOrderCode()
                                        + (cleanNote.isEmpty() ? "" : " - " + cleanNote))
                                .createdBy(staff)
                                .build();
                        inventoryTransactionRepository.save(importTx);
                    }
                }
            }

            historyNote = "[Kho] Thủ kho [" + staff.getName() + "] đã kiểm tra hàng trả về đạt chuẩn & nhập lại tồn kho (Phiếu " + importTicketCode + ")."
                    + (cleanNote.isEmpty() ? "" : " Ghi chú: " + cleanNote);
        } else {
            // Hàng hư hỏng / không đạt chuẩn bán lại -> giữ stockReleased = false, không cộng tồn kho
            lockedOrder.setReturnInspectionResult("DAMAGED");
            lockedOrder.setReturnInspectedAt(LocalDateTime.now());
            lockedOrder.setReturnInspectedBy(staff);
            orderRepository.save(lockedOrder);

            historyNote = "[Kho] Thủ kho [" + staff.getName() + "] đã kiểm tra hàng trả về & đánh dấu HÀNG LỖI / HƯ HỎNG (Không nhập lại tồn kho). Tình trạng: " + cleanNote;
        }

        OrderStatusHistory history = OrderStatusHistory.builder()
                .order(lockedOrder)
                .status(OrderStatus.returned.getValue())
                .note(historyNote)
                .changedBy(staff)
                .build();
        orderStatusHistoryRepository.save(history);

        orderRealtimePublisher.publishOrderChanged(lockedOrder);
        log.info("✅ Bộ phận kho [{}] đã xử lý kiểm hàng hoàn đơn #{} với kết quả [{}]",
                staffEmail, lockedOrder.getOrderCode(), decision);

        return adminOrderService.getAdminOrderById(lockedOrder.getId());
    }
}
