package com.web.ap_sports.repository;

import com.web.ap_sports.entity.OrderStatusHistory;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface OrderStatusHistoryRepository extends JpaRepository<OrderStatusHistory, Long> {
    List<OrderStatusHistory> findByOrderIdOrderByCreatedAtDesc(Long orderId);

    /**
     * Truy xuất bản ghi chuyển trạng thái mới nhất (VD: "delivered") phục vụ đối chiếu mốc thời gian giao hàng
     * cho các đơn cũ phát sinh trước khi có cột delivered_at.
     */
    Optional<OrderStatusHistory> findFirstByOrderIdAndStatusOrderByCreatedAtDesc(Long orderId, String status);
}
