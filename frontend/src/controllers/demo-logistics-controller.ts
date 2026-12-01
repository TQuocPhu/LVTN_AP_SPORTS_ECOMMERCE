import { apiClient, ApiResponse } from '@/services/api-client';
import { AdminOrderDetail, DemoShipperOption, UpdateOrderStatusPayload } from '@/types/admin-order';
import { PageResponse } from '@/types/voucher';

/**
 * Khóa truy cập Portal mô phỏng (phải khớp `app.demo.logistics.key` ở Backend).
 * Portal demo không có đăng nhập nên dùng khóa riêng thay cho JWT.
 */
const DEMO_KEY = process.env.NEXT_PUBLIC_DEMO_KEY || 'ap-sports-demo-logistics-key';
const DEMO_HEADERS = { 'X-Demo-Key': DEMO_KEY };

export const demoLogisticsController = {
  /**
   * Truy vấn danh sách đơn hàng cho các Demo Portals (GHN Station, Carrier Transit, Shipper App)
   */
  async getDemoOrders(status: string, page = 0, size = 10): Promise<ApiResponse<PageResponse<AdminOrderDetail>>> {
    return apiClient.get<ApiResponse<PageResponse<AdminOrderDetail>>>(
      `/demo/logistics/orders?status=${status}&page=${page}&size=${size}`,
      { suppressErrorToast: true }
    );
  },

  /**
   * Truy vấn lịch sử đơn hàng đã xử lý / đã giao cho các Demo Portals
   */
  async getDemoOrderHistory(
    status?: string,
    page = 0,
    size = 10
  ): Promise<ApiResponse<PageResponse<AdminOrderDetail>>> {
    const params = new URLSearchParams({
      page: String(page),
      size: String(size),
    });
    if (status && status !== 'ALL') {
      params.append('status', status);
    }
    return apiClient.get<ApiResponse<PageResponse<AdminOrderDetail>>>(
      `/demo/logistics/orders/history?${params.toString()}`,
      { suppressErrorToast: true }
    );
  },

  /**
   * Cập nhật trạng thái đơn hàng từ các Demo Portals
   */
  async updateOrderStatus(id: number, payload: UpdateOrderStatusPayload): Promise<ApiResponse<AdminOrderDetail>> {
    return apiClient.put<ApiResponse<AdminOrderDetail>>(`/demo/logistics/orders/${id}/status`, payload, {
      showSuccessToast: true,
    });
  },

  /**
   * Phân công tài xế (GHN_SHIPPER) cho đơn 'shipped' ở Portal 2 (giữ nguyên trạng thái chờ Shipper xuất bến)
   */
  async assignShipper(
    orderId: number,
    shipperId: number,
    note?: string
  ): Promise<ApiResponse<AdminOrderDetail>> {
    return apiClient.put<ApiResponse<AdminOrderDetail>>(
      `/demo/logistics/orders/${orderId}/assign-shipper`,
      { shipperId, note },
      { showSuccessToast: true }
    );
  },

  /**
   * Tài xế (Portal 3) xác nhận xuất bến đi giao đồng loạt các đơn 'shipped' cùng Tỉnh/Thành phố
   */
  async batchStartDelivery(
    orderIds: number[],
    note?: string
  ): Promise<ApiResponse<AdminOrderDetail[]>> {
    return apiClient.put<ApiResponse<AdminOrderDetail[]>>(
      '/demo/logistics/orders/batch-start-delivery',
      { orderIds, note },
      { showSuccessToast: true }
    );
  },

  /**
   * Tài xế (Portal 3) báo sự cố dọc đường và bàn giao đơn 'shipping' quay về trạm ('shipped')
   */
  async returnToStation(
    orderId: number,
    reason: string
  ): Promise<ApiResponse<AdminOrderDetail>> {
    return apiClient.put<ApiResponse<AdminOrderDetail>>(
      `/demo/logistics/orders/${orderId}/return-to-station`,
      { reason },
      { showSuccessToast: true }
    );
  },

  /**
   * Lấy danh sách tài xế giao hàng (GHN_SHIPPER) và trạng thái tuyến tỉnh theo đơn cần giao ở Portal 2
   */
  async getAvailableShippers(orderId?: number): Promise<ApiResponse<DemoShipperOption[]>> {
    const query = orderId ? `?orderId=${orderId}` : '';
    return apiClient.get<ApiResponse<DemoShipperOption[]>>(`/demo/logistics/shippers${query}`, {
      suppressErrorToast: true,
    });
  },
};
