package com.web.ap_sports.service.admin;

import com.web.ap_sports.dto.request.admin.AdminOrderFilterRequest;
import com.web.ap_sports.dto.request.admin.CancelOrderRequest;
import com.web.ap_sports.dto.request.admin.UpdateOrderStatusRequest;
import com.web.ap_sports.dto.response.admin.AdminOrderDetailResponse;
import com.web.ap_sports.dto.response.admin.AdminOrderSummaryResponse;
import com.web.ap_sports.enums.OrderStatus;
import org.springframework.data.domain.Page;

import java.util.List;
import java.util.Map;

public interface AdminOrderService {
    Page<AdminOrderDetailResponse> getAdminOrders(AdminOrderFilterRequest filterRequest);
    AdminOrderSummaryResponse getOrderSummary();
    AdminOrderDetailResponse getAdminOrderById(Long id);
    AdminOrderDetailResponse getAdminOrderByCode(String orderCode);
    AdminOrderDetailResponse confirmOrder(Long id, String staffEmail);
    AdminOrderDetailResponse updateOrderStatus(Long id, UpdateOrderStatusRequest request, String staffEmail);
    AdminOrderDetailResponse cancelOrder(Long id, CancelOrderRequest request, String staffEmail);
    AdminOrderDetailResponse markOrderRefunded(Long id, String staffEmail);
    void sendEInvoice(Long id);
    List<Map<String, Object>> getAvailableShippersForOrder(Long orderId);
    AdminOrderDetailResponse assignShipperToOrder(Long orderId, Long shipperId, String note, String actorEmail);
    List<AdminOrderDetailResponse> batchStartDeliveryByShipper(List<Long> orderIds, String note, String shipperEmail);
    AdminOrderDetailResponse returnOrderToStation(Long orderId, String reason, String actorEmail);
    Page<AdminOrderDetailResponse> getLogisticsOrderHistory(List<OrderStatus> statuses, Long assignedShipperId, int page, int size);
}
