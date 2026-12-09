package com.web.ap_sports.repository;

import com.web.ap_sports.entity.Order;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import com.web.ap_sports.enums.OrderStatus;

@Repository
public interface OrderRepository extends JpaRepository<Order, Long>, JpaSpecificationExecutor<Order> {
    Optional<Order> findByOrderCode(String orderCode);
    
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT o FROM Order o WHERE o.orderCode = :orderCode")
    Optional<Order> findByOrderCodeForUpdate(@org.springframework.data.repository.query.Param("orderCode") String orderCode);
    
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT o FROM Order o WHERE o.id = :id")
    Optional<Order> findByIdForUpdate(@org.springframework.data.repository.query.Param("id") Long id);
    
    Optional<Order> findByIdAndUserId(Long id, Long userId);
    
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT o FROM Order o WHERE o.orderCode = :orderCode AND o.user.id = :userId")
    Optional<Order> findByOrderCodeAndUserIdForUpdate(@org.springframework.data.repository.query.Param("orderCode") String orderCode, @org.springframework.data.repository.query.Param("userId") Long userId);
    
    Optional<Order> findByOrderCodeAndUserId(String orderCode, Long userId);
    Page<Order> findByUserIdOrderByCreatedAtDesc(Long userId, Pageable pageable);
    Page<Order> findByUserIdAndStatusOrderByCreatedAtDesc(Long userId, OrderStatus status, Pageable pageable);
    long countByUserIdAndCouponIdAndStatusNotIn(Long userId, Long couponId, List<OrderStatus> excludedStatuses);

    @Query("SELECT o.coupon.id, COUNT(o) FROM Order o WHERE o.user.id = :userId AND o.coupon IS NOT NULL AND o.status NOT IN :excludedStatuses GROUP BY o.coupon.id")
    List<Object[]> findCouponUsageCountsByUserId(
            @org.springframework.data.repository.query.Param("userId") Long userId,
            @org.springframework.data.repository.query.Param("excludedStatuses") List<OrderStatus> excludedStatuses);
    long countByUserIdAndStatusIn(Long userId, List<OrderStatus> statuses);
    List<Order> findByUserIdAndStatusIn(Long userId, List<OrderStatus> statuses);

    long countByStatus(OrderStatus status);
    boolean existsByShippingAddressId(Long shippingAddressId);

    @Query("SELECT SUM(o.finalAmount) FROM Order o WHERE o.status = com.web.ap_sports.enums.OrderStatus.delivered OR o.status = com.web.ap_sports.enums.OrderStatus.completed")
    BigDecimal sumDeliveredRevenue();

    @Query("SELECT o FROM Order o " +
           "LEFT JOIN FETCH o.processedByStaff " +
           "LEFT JOIN FETCH o.user " +
           "WHERE (CAST(:fromDate AS java.time.LocalDateTime) IS NULL OR o.createdAt >= :fromDate) " +
           "AND (CAST(:toDate AS java.time.LocalDateTime) IS NULL OR o.createdAt <= :toDate) " +
           "AND (:staffId IS NULL OR (o.processedByStaff IS NOT NULL AND o.processedByStaff.id = :staffId)) " +
           "ORDER BY o.createdAt ASC")
    List<Order> findOrdersForReport(
            @org.springframework.data.repository.query.Param("fromDate") java.time.LocalDateTime fromDate,
            @org.springframework.data.repository.query.Param("toDate") java.time.LocalDateTime toDate,
            @org.springframework.data.repository.query.Param("staffId") Long staffId
    );

    Page<Order> findByProcessedByStaffIdOrderByCreatedAtDesc(Long staffId, Pageable pageable);

    /**
     * Truy vấn danh sách đơn hàng do đúng một nhân viên bán hàng xác nhận & phụ trách, lọc theo tập trạng thái.
     */
    Page<Order> findByProcessedByStaffIdAndStatusInOrderByCreatedAtDesc(
            Long staffId,
            List<OrderStatus> statuses,
            Pageable pageable
    );

    /**
     * Truy vấn danh sách các đơn hàng đã áp dụng một mã giảm giá (Coupon) cụ thể để hiển thị trong Modal chi tiết Voucher.
     */
    @Query("SELECT o FROM Order o " +
           "LEFT JOIN FETCH o.user " +
           "LEFT JOIN FETCH o.shippingAddress " +
           "WHERE o.coupon IS NOT NULL AND o.coupon.id = :couponId " +
           "ORDER BY o.createdAt DESC")
    List<Order> findOrdersByCouponIdWithCustomer(
            @org.springframework.data.repository.query.Param("couponId") Long couponId,
            Pageable pageable
    );

    @Query("SELECT COUNT(o) FROM Order o WHERE o.coupon IS NOT NULL AND o.coupon.id = :couponId AND o.status NOT IN :excludedStatuses")
    long countValidOrdersByCouponId(
            @org.springframework.data.repository.query.Param("couponId") Long couponId,
            @org.springframework.data.repository.query.Param("excludedStatuses") List<OrderStatus> excludedStatuses
    );

    @Query("SELECT COALESCE(SUM(o.discountAmount), 0) FROM Order o WHERE o.coupon IS NOT NULL AND o.coupon.id = :couponId AND o.status NOT IN :excludedStatuses")
    BigDecimal sumDiscountByCouponId(
            @org.springframework.data.repository.query.Param("couponId") Long couponId,
            @org.springframework.data.repository.query.Param("excludedStatuses") List<OrderStatus> excludedStatuses
    );

    @Query("SELECT COALESCE(SUM(o.finalAmount), 0) FROM Order o WHERE o.coupon IS NOT NULL AND o.coupon.id = :couponId AND o.status IN :completedStatuses")
    BigDecimal sumCompletedRevenueByCouponId(
            @org.springframework.data.repository.query.Param("couponId") Long couponId,
            @org.springframework.data.repository.query.Param("completedStatuses") List<OrderStatus> completedStatuses
    );

    @Query("SELECT COUNT(o) FROM Order o WHERE o.coupon IS NOT NULL AND o.coupon.id = :couponId AND o.status IN :completedStatuses")
    long countCompletedOrdersByCouponId(
            @org.springframework.data.repository.query.Param("couponId") Long couponId,
            @org.springframework.data.repository.query.Param("completedStatuses") List<OrderStatus> completedStatuses
    );

    /**
     * Tìm ID các đơn hàng VNPay còn ở trạng thái pending quá thời hạn thanh toán (15 phút)
     * để Scheduler tự động chuyển sang payment_failed và hoàn trả tồn kho.
     */
    @Query("SELECT DISTINCT o.id FROM Order o JOIN Payment p ON p.order.id = o.id " +
           "WHERE o.status = com.web.ap_sports.enums.OrderStatus.pending " +
           "AND p.paymentMethod = com.web.ap_sports.entity.Payment$PaymentMethod.vnpay " +
           "AND p.status = com.web.ap_sports.entity.Payment$PaymentStatus.pending " +
           "AND COALESCE(o.updatedAt, o.createdAt) < :cutoffTime")
    List<Long> findExpiredPendingVNPayOrderIds(
            @org.springframework.data.repository.query.Param("cutoffTime") java.time.LocalDateTime cutoffTime
    );

    /**
     * Lấy danh sách đơn hàng theo tài xế được gán (assigned_shipper_id) và trạng thái kèm địa chỉ nhận hàng.
     */
    @Query("SELECT o FROM Order o LEFT JOIN FETCH o.shippingAddress " +
           "WHERE o.assignedShipper IS NOT NULL AND o.assignedShipper.id = :shipperId AND o.status = :status")
    List<Order> findByAssignedShipperIdAndStatusWithAddress(
            @org.springframework.data.repository.query.Param("shipperId") Long shipperId,
            @org.springframework.data.repository.query.Param("status") OrderStatus status
    );

    /**
     * Lấy toàn bộ đơn hàng đang ở một trạng thái vận chuyển có gắn tài xế kèm địa chỉ nhận hàng.
     */
    @Query("SELECT o FROM Order o LEFT JOIN FETCH o.shippingAddress LEFT JOIN FETCH o.assignedShipper " +
           "WHERE o.assignedShipper IS NOT NULL AND o.status = :status")
    List<Order> findByAssignedShipperIsNotNullAndStatusWithAddress(
            @org.springframework.data.repository.query.Param("status") OrderStatus status
    );

    /**
     * Lấy lịch sử đơn hàng của một Shipper cụ thể theo tập trạng thái (delivered, completed).
     */
    Page<Order> findByAssignedShipperIdAndStatusInOrderByUpdatedAtDesc(
            Long shipperId,
            List<OrderStatus> statuses,
            Pageable pageable
    );

    /**
     * Lấy lịch sử đơn hàng toàn bưu cục theo tập trạng thái vận chuyển.
     */
    Page<Order> findByStatusInOrderByUpdatedAtDesc(
            List<OrderStatus> statuses,
            Pageable pageable
    );

    /**
     * Lấy danh sách đơn hàng theo tài xế được gán (assigned_shipper_id) và tập trạng thái kèm địa chỉ nhận hàng.
     */
    @Query("SELECT o FROM Order o LEFT JOIN FETCH o.shippingAddress " +
           "WHERE o.assignedShipper IS NOT NULL AND o.assignedShipper.id = :shipperId AND o.status IN :statuses")
    List<Order> findByAssignedShipperIdAndStatusInWithAddress(
            @org.springframework.data.repository.query.Param("shipperId") Long shipperId,
            @org.springframework.data.repository.query.Param("statuses") List<OrderStatus> statuses
    );

    /**
     * Lấy toàn bộ đơn hàng đang ở tập trạng thái vận chuyển có gắn tài xế kèm địa chỉ nhận hàng.
     */
    @Query("SELECT o FROM Order o LEFT JOIN FETCH o.shippingAddress LEFT JOIN FETCH o.assignedShipper " +
           "WHERE o.assignedShipper IS NOT NULL AND o.status IN :statuses")
    List<Order> findByAssignedShipperIsNotNullAndStatusInWithAddress(
            @org.springframework.data.repository.query.Param("statuses") List<OrderStatus> statuses
    );

    /**
     * Khóa bi quan hàng loạt đơn hàng theo thứ tự ID tăng dần để tránh deadlock khi Shipper xuất bến nhiều đơn cùng lúc.
     */
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT o FROM Order o WHERE o.id IN :ids ORDER BY o.id ASC")
    List<Order> findByIdInForUpdate(
            @org.springframework.data.repository.query.Param("ids") List<Long> ids
    );

    /**
     * Lấy danh sách đơn hàng có áp dụng mã giảm giá (JOIN FETCH Coupon) trong khoảng thời gian phục vụ báo cáo thống kê Voucher.
     */
    @Query("SELECT o FROM Order o " +
           "JOIN FETCH o.coupon c " +
           "WHERE (CAST(:fromDate AS java.time.LocalDateTime) IS NULL OR o.createdAt >= :fromDate) " +
           "AND (CAST(:toDate AS java.time.LocalDateTime) IS NULL OR o.createdAt <= :toDate) " +
           "ORDER BY o.createdAt ASC")
    List<Order> findOrdersWithCouponForReport(
            @org.springframework.data.repository.query.Param("fromDate") LocalDateTime fromDate,
            @org.springframework.data.repository.query.Param("toDate") LocalDateTime toDate
    );

    /**
     * Đếm tổng số đơn hàng hợp lệ toàn hệ thống trong khoảng thời gian (không tính hủy, hoàn trả, lỗi thanh toán)
     * để tính tỷ lệ phần trăm đơn hàng có áp dụng mã giảm giá.
     */
    @Query("SELECT COUNT(o) FROM Order o " +
           "WHERE (CAST(:fromDate AS java.time.LocalDateTime) IS NULL OR o.createdAt >= :fromDate) " +
           "AND (CAST(:toDate AS java.time.LocalDateTime) IS NULL OR o.createdAt <= :toDate) " +
           "AND o.status NOT IN :excludedStatuses")
    long countValidOrdersInRangeForReport(
            @org.springframework.data.repository.query.Param("fromDate") LocalDateTime fromDate,
            @org.springframework.data.repository.query.Param("toDate") LocalDateTime toDate,
            @org.springframework.data.repository.query.Param("excludedStatuses") List<OrderStatus> excludedStatuses
    );

    /**
     * Lấy danh sách đơn trả hàng (returned) chưa nhập lại kho và chưa có kết quả kiểm hàng hoàn.
     */
    List<Order> findByStatusAndStockReleasedFalseAndReturnInspectionResultIsNullOrderByUpdatedAtDesc(OrderStatus status);
}
