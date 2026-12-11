package com.web.ap_sports.repository;

import com.web.ap_sports.entity.SupportReport;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface SupportReportRepository extends JpaRepository<SupportReport, Long> {

    /**
     * Danh sách báo cáo vi phạm phân trang cho Admin
     */
    Page<SupportReport> findByStatusOrderByCreatedAtDesc(String status, Pageable pageable);

    /**
     * Danh sách báo cáo theo trạng thái không phân trang
     */
    List<SupportReport> findByStatusOrderByCreatedAtDesc(String status);

    /**
     * Đếm số lượng báo cáo theo trạng thái phục vụ thống kê nhanh trên Admin
     */
    long countByStatus(String status);

    /**
     * Đếm số lượng báo cáo theo nhân viên gửi và trạng thái
     */
    long countByReportedByStaffIdAndStatus(Long staffId, String status);

    /**
     * Đếm tổng số báo cáo do một nhân viên đã gửi
     */
    long countByReportedByStaffId(Long staffId);

    /**
     * Tìm kiếm & lọc toàn bộ báo cáo vi phạm cho Admin (hỗ trợ ALL hoặc trạng thái cụ thể + từ khóa)
     */
    @Query("SELECT r FROM SupportReport r " +
           "JOIN FETCH r.reportedCustomer cust " +
           "JOIN FETCH r.reportedByStaff staff " +
           "LEFT JOIN FETCH r.processedByAdmin adm " +
           "JOIN FETCH r.conversation conv " +
           "WHERE (:status = '' OR r.status = :status) " +
           "AND (:keyword = '' OR LOWER(cust.name) LIKE :keyword OR LOWER(cust.email) LIKE :keyword " +
           "     OR LOWER(staff.name) LIKE :keyword OR LOWER(r.reason) LIKE :keyword) " +
           "ORDER BY CASE WHEN r.status = 'PENDING' THEN 0 ELSE 1 END, r.createdAt DESC")
    Page<SupportReport> searchReportsForAdmin(
            @Param("status") String status,
            @Param("keyword") String keyword,
            Pageable pageable);

    /**
     * Tìm kiếm & lọc các báo cáo vi phạm do chính nhân viên đang đăng nhập gửi lên (chống IDOR)
     */
    @Query("SELECT r FROM SupportReport r " +
           "JOIN FETCH r.reportedCustomer cust " +
           "JOIN FETCH r.reportedByStaff staff " +
           "LEFT JOIN FETCH r.processedByAdmin adm " +
           "JOIN FETCH r.conversation conv " +
           "WHERE staff.id = :staffId " +
           "AND (:status = '' OR r.status = :status) " +
           "AND (:keyword = '' OR LOWER(cust.name) LIKE :keyword OR LOWER(cust.email) LIKE :keyword " +
           "     OR LOWER(r.reason) LIKE :keyword) " +
           "ORDER BY r.createdAt DESC")
    Page<SupportReport> searchReportsByStaff(
            @Param("staffId") Long staffId,
            @Param("status") String status,
            @Param("keyword") String keyword,
            Pageable pageable);

    /**
     * Lịch sử báo cáo đối với một khách hàng cụ thể
     */
    List<SupportReport> findByReportedCustomerIdOrderByCreatedAtDesc(Long customerId);

    /**
     * Kiểm tra xem ca hỗ trợ đã có báo cáo với trạng thái cụ thể (ví dụ PENDING) chưa
     */
    boolean existsByConversationIdAndStatus(Long conversationId, String status);

    /**
     * Lấy báo cáo vi phạm mới nhất của một ca hỗ trợ theo trạng thái (ví dụ PENDING để Admin xem xét)
     */
    Optional<SupportReport> findFirstByConversationIdAndStatusOrderByCreatedAtDesc(Long conversationId, String status);
}
