package com.web.ap_sports.dto.response.support;

import lombok.*;
import java.time.LocalDateTime;
import java.util.List;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SupportReportResponse {

    private Long id;
    private Long conversationId;
    private String conversationStatus;
    private Long reportedCustomerId;
    private String reportedCustomerName;
    private String reportedCustomerEmail;
    private String customerStatus;
    private Long reportedByStaffId;
    private String reportedByStaffName;
    private String reason;
    private String evidenceImageUrls;
    private List<String> evidenceUrls;
    private String status;
    private String adminNote;
    private Long processedByAdminId;
    private String processedByAdminName;
    private LocalDateTime processedAt;
    private LocalDateTime createdAt;

    /**
     * Thống kê số lượng báo cáo theo từng trạng thái phục vụ bộ đếm nhanh trên giao diện Quản trị/Nhân viên.
     */
    public record Summary(long total, long pending, long processed, long rejected) {}
}
