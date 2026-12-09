import { apiClient } from '@/services/api/client';
import { ApiResponse } from '@/types/api';
import { OrderResponse, ReorderResponse } from '@/types/order';

export interface PaginatedOrdersResponse {
  content: OrderResponse[];
  totalPages: number;
  totalElements: number;
  size: number;
  number: number;
  first: boolean;
  last: boolean;
}

export const customerOrderController = {
  /**
   * Lấy danh sách đơn hàng của khách hàng theo bộ lọc trạng thái & phân trang
   */
  async getMyOrders(
    status: string = 'ALL',
    keyword: string = '',
    sortBy: string = 'createdAt',
    sortDir: string = 'DESC',
    page: number = 0,
    size: number = 10,
    startDate?: string,
    endDate?: string,
    paymentMethod?: string,
    paymentStatus?: string
  ): Promise<ApiResponse<PaginatedOrdersResponse>> {
    let url = `/customer/orders/my-orders?status=${encodeURIComponent(
      status
    )}&page=${page}&size=${size}`;
    if (paymentMethod && paymentMethod !== 'ALL') {
      url += `&paymentMethod=${encodeURIComponent(paymentMethod)}`;
    }
    if (paymentStatus && paymentStatus !== 'ALL') {
      url += `&paymentStatus=${encodeURIComponent(paymentStatus)}`;
    }
    if (keyword && keyword.trim()) {
      url += `&keyword=${encodeURIComponent(keyword.trim())}`;
    }
    if (sortBy) {
      url += `&sortBy=${encodeURIComponent(sortBy)}`;
    }
    if (sortDir) {
      url += `&sortDir=${encodeURIComponent(sortDir)}`;
    }
    if (startDate && startDate.trim()) {
      url += `&startDate=${encodeURIComponent(startDate.trim())}`;
    }
    if (endDate && endDate.trim()) {
      url += `&endDate=${encodeURIComponent(endDate.trim())}`;
    }
    return apiClient.get<ApiResponse<PaginatedOrdersResponse>>(url);
  },

  /**
   * Lấy thông tin chi tiết đơn hàng theo mã đơn
   */
  async getOrderByCode(orderCode: string): Promise<ApiResponse<OrderResponse>> {
    return apiClient.get<ApiResponse<OrderResponse>>(`/customer/orders/${encodeURIComponent(orderCode)}`);
  },

  /**
   * Hủy đơn hàng bởi khách hàng (Chỉ hủy được khi đơn chưa gửi/bàn giao bưu cục GHN)
   */
  async cancelMyOrder(
    orderCode: string,
    reason?: string
  ): Promise<ApiResponse<OrderResponse>> {
    return apiClient.put<ApiResponse<OrderResponse>>(
      `/customer/orders/${encodeURIComponent(orderCode)}/cancel`,
      { reason: reason || 'Khách hàng hủy đơn qua giao diện cá nhân' }
    );
  },

  /**
   * Gửi yêu cầu Trả Hàng / Hoàn Tiền bởi khách hàng (Chỉ khi đơn đã giao thành công)
   */
  async returnMyOrder(
    orderCode: string,
    reason?: string
  ): Promise<ApiResponse<OrderResponse>> {
    return apiClient.put<ApiResponse<OrderResponse>>(
      `/customer/orders/${encodeURIComponent(orderCode)}/return`,
      { reason: reason || 'Khách hàng gửi yêu cầu Trả Hàng / Hoàn Tiền' }
    );
  },

  /**
   * Khách hàng xác nhận đã nhận được hàng và hoàn tất đơn hàng (Chuyển sang completed)
   */
  async completeMyOrder(orderCode: string): Promise<ApiResponse<OrderResponse>> {
    return apiClient.put<ApiResponse<OrderResponse>>(
      `/customer/orders/${encodeURIComponent(orderCode)}/complete`
    );
  },

  /**
   * Mua lại các sản phẩm từ đơn hàng cũ vào giỏ hàng hiện tại.
   * Tắt auto-toast của apiClient để hook `useCustomerOrders` tự hiển thị duy nhất 1 thông báo chi tiết.
   */
  async reorderMyOrder(orderCode: string): Promise<ApiResponse<ReorderResponse>> {
    return apiClient.post<ApiResponse<ReorderResponse>>(
      `/customer/orders/${encodeURIComponent(orderCode)}/reorder`,
      undefined,
      {
        showSuccessToast: false,
        suppressErrorToast: true,
      }
    );
  },
};

