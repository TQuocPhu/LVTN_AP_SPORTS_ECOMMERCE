package com.web.ap_sports.util;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.web.ap_sports.dto.response.support.SupportReportResponse;
import com.web.ap_sports.entity.SupportConversation;
import com.web.ap_sports.entity.SupportReport;
import com.web.ap_sports.entity.User;

import java.util.Collections;
import java.util.List;

/**
 * Tiện ích dùng chung cho Báo cáo vi phạm khách hàng (Chuẩn hóa bộ lọc và chuyển đổi DTO).
 */
public final class SupportReportUtils {

    private SupportReportUtils() {}

    /**
     * Chuẩn hóa tham số lọc trạng thái cho truy vấn JPQL trên PostgreSQL
     * (trả về chuỗi rỗng "" khi lọc TẤT CẢ để tránh lỗi suy luận kiểu dữ liệu với NULL).
     */
    public static String normalizeStatusFilter(String status) {
        if (status == null || status.isBlank() || "ALL".equalsIgnoreCase(status.trim())) {
            return "";
        }
        return status.trim().toUpperCase();
    }

    /**
     * Chuẩn hóa chuỗi từ khóa tìm kiếm dạng LIKE (%keyword%) cho truy vấn JPQL.
     */
    public static String normalizeKeywordPattern(String keyword) {
        if (keyword == null || keyword.isBlank()) {
            return "";
        }
        return "%" + keyword.trim().toLowerCase() + "%";
    }

    /**
     * Giải mã chuỗi JSON danh sách URL ảnh bằng chứng thành List<String> an toàn.
     */
    public static List<String> parseEvidenceUrls(String rawJson, ObjectMapper objectMapper) {
        if (rawJson == null || rawJson.isBlank() || objectMapper == null) {
            return Collections.emptyList();
        }
        try {
            List<String> urls = objectMapper.readValue(
                    rawJson,
                    objectMapper.getTypeFactory().constructCollectionType(List.class, String.class)
            );
            return urls != null ? urls : Collections.emptyList();
        } catch (Exception ignored) {
            return Collections.emptyList();
        }
    }

    /**
     * Chuyển đổi Entity SupportReport sang DTO SupportReportResponse thống nhất cho cả Admin và Staff.
     */
    public static SupportReportResponse toResponse(SupportReport report, ObjectMapper objectMapper) {
        SupportConversation conv = report.getConversation();
        User customer = report.getReportedCustomer();
        User staff = report.getReportedByStaff();
        User admin = report.getProcessedByAdmin();

        return SupportReportResponse.builder()
                .id(report.getId())
                .conversationId(conv != null ? conv.getId() : null)
                .conversationStatus(conv != null ? conv.getStatus() : null)
                .reportedCustomerId(customer != null ? customer.getId() : null)
                .reportedCustomerName(customer != null ? customer.getName() : "Không rõ")
                .reportedCustomerEmail(customer != null ? customer.getEmail() : "Không rõ")
                .customerStatus(customer != null && customer.getStatus() != null ? customer.getStatus().name() : null)
                .reportedByStaffId(staff != null ? staff.getId() : null)
                .reportedByStaffName(staff != null ? staff.getName() : "Không rõ")
                .reason(report.getReason())
                .evidenceImageUrls(report.getEvidenceImageUrls())
                .evidenceUrls(parseEvidenceUrls(report.getEvidenceImageUrls(), objectMapper))
                .status(report.getStatus())
                .adminNote(report.getAdminNote())
                .processedByAdminId(admin != null ? admin.getId() : null)
                .processedByAdminName(admin != null ? admin.getName() : null)
                .processedAt(report.getProcessedAt())
                .createdAt(report.getCreatedAt())
                .build();
    }
}
