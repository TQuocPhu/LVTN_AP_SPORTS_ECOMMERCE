import { apiClient, ApiResponse } from '@/services/api-client';
import {
  SupportReport,
  SupportReportListQuery,
  SupportReportPageData,
  SupportReportSummary,
  ProcessSupportReportRequest,
  RejectSupportReportRequest,
} from '@/types/support-chat';

/**
 * Controller xử lý các API Phê duyệt & Quản lý Báo Cáo Vi Phạm dành cho Ban Quản Trị (Admin).
 * Tuân thủ quy chuẩn Layer Architecture: component/hook -> controller -> apiClient -> backend API.
 */
export const adminSupportReportController = {
  /**
   * Lấy danh sách toàn bộ báo cáo vi phạm có lọc trạng thái, từ khóa và phân trang cho Admin.
   */
  async getReports(
    query: SupportReportListQuery = {}
  ): Promise<ApiResponse<SupportReportPageData>> {
    const params = new URLSearchParams();
    if (query.status) params.set('status', query.status);
    if (query.keyword?.trim()) params.set('keyword', query.keyword.trim());
    params.set('page', String(query.page ?? 0));
    params.set('size', String(query.size ?? 10));
    return apiClient.get<ApiResponse<SupportReportPageData>>(
      `/admin/support-reports?${params.toString()}`,
      { showSuccessToast: false, suppressErrorToast: true }
    );
  },

  /**
   * Lấy thống kê số lượng báo cáo vi phạm theo từng trạng thái cho Admin.
   */
  async getReportSummary(): Promise<ApiResponse<SupportReportSummary>> {
    return apiClient.get<ApiResponse<SupportReportSummary>>(
      '/admin/support-reports/summary',
      { showSuccessToast: false, suppressErrorToast: true }
    );
  },

  /**
   * Lấy danh sách toàn bộ báo cáo vi phạm đang ở trạng thái chờ duyệt (PENDING).
   */
  async getPendingReports(): Promise<ApiResponse<SupportReport[]>> {
    return apiClient.get<ApiResponse<SupportReport[]>>(
      '/admin/support-reports/pending',
      { showSuccessToast: false, suppressErrorToast: true }
    );
  },

  /**
   * Lấy thông tin chi tiết báo cáo vi phạm đang chờ duyệt của một ca hỗ trợ cụ thể.
   * @param conversationId ID của ca hỗ trợ
   */
  async getPendingReportByConversation(
    conversationId: number
  ): Promise<ApiResponse<SupportReport>> {
    return apiClient.get<ApiResponse<SupportReport>>(
      `/admin/support-reports/conversation/${conversationId}`,
      { showSuccessToast: false, suppressErrorToast: true }
    );
  },

  /**
   * Phê duyệt báo cáo vi phạm: Chuyển trạng thái báo cáo sang PROCESSED,
   * tùy chọn khóa vĩnh viễn tài khoản khách hàng (chuyển sang UserStatus.banned),
   * đóng ca hỗ trợ và gửi thông báo hệ thống qua WebSocket.
   * @param reportId ID của báo cáo
   * @param data Dữ liệu xử phạt (banCustomer, adminNote)
   */
  async processReport(
    reportId: number,
    data: ProcessSupportReportRequest
  ): Promise<ApiResponse<SupportReport>> {
    return apiClient.post<ApiResponse<SupportReport>>(
      `/admin/support-reports/${reportId}/process`,
      data,
      { showSuccessToast: true, suppressErrorToast: false }
    );
  },

  /**
   * Bác bỏ báo cáo vi phạm: Chuyển trạng thái báo cáo sang REJECTED,
   * giữ nguyên tài khoản khách hàng, giải phóng cờ chờ duyệt để ca hỗ trợ tiếp tục hoặc đóng.
   * @param reportId ID của báo cáo
   * @param data Dữ liệu bác bỏ (adminNote)
   */
  async rejectReport(
    reportId: number,
    data: RejectSupportReportRequest
  ): Promise<ApiResponse<SupportReport>> {
    return apiClient.post<ApiResponse<SupportReport>>(
      `/admin/support-reports/${reportId}/reject`,
      data,
      { showSuccessToast: true, suppressErrorToast: false }
    );
  },
};

