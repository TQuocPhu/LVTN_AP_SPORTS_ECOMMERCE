import { useState, useEffect, useCallback, useMemo } from 'react';
import { demoLogisticsController } from '@/controllers/demo-logistics-controller';
import { AdminOrderDetail, DemoShipperOption } from '@/types/admin-order';
import { calculateRealTimeProgress } from '@/utils/logistics-sync';
import { calculateOrderDistanceKm } from '@/utils/geo-distance';

export interface ShippedProvinceGroup {
  provinceKey: string;
  provinceLabel: string;
  orders: AdminOrderDetail[];
  totalAmount: number;
}

/**
 * Chuẩn hóa khóa Tỉnh/Thành phố để gom nhóm các đơn chờ xuất bến trên App Shipper khớp với quy tắc Backend.
 */
function buildProvinceGroupKey(order: AdminOrderDetail): { key: string; label: string } {
  const addr = order.shippingAddress;
  const rawCity = addr?.city?.trim() || '';
  const label = rawCity || 'Chưa rõ khu vực';

  if (addr?.provinceId) {
    return { key: `pid:${addr.provinceId}`, label };
  }

  const normalized = rawCity
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(thanh pho|tinh|tp)\s+/, '')
    .trim();

  if (normalized === 'ho chi minh' || normalized === 'hcm') {
    return { key: 'city:ho chi minh', label };
  }
  return { key: normalized ? `city:${normalized}` : `order:${order.id}`, label };
}

export function useDemoLogistics(targetStatus: string) {
  const [orders, setOrders] = useState<AdminOrderDetail[]>([]);
  // Danh sách đơn 'shipped' đã gán cho Shipper hiện tại (chờ Shipper bấm xuất bến 1 lượt ở Portal 3)
  const [assignedShippedOrders, setAssignedShippedOrders] = useState<AdminOrderDetail[]>([]);
  const [batchStartingKey, setBatchStartingKey] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Bộ đếm tick mỗi 2 giây để đồng bộ tiến độ xe chạy theo thời gian thực trên Portal Giao Hàng
  const [, setProgressTick] = useState<number>(0);
  // Danh sách shipper và modal phân công shipper ở Portal 2 (shipped -> shipping)
  const [shippers, setShippers] = useState<DemoShipperOption[]>([]);
  const [loadingShippers, setLoadingShippers] = useState<boolean>(false);
  const [orderToAssign, setOrderToAssign] = useState<AdminOrderDetail | null>(null);
  const [selectedShipperId, setSelectedShipperId] = useState<number | null>(null);

  // Modal báo sự cố dọc đường / bàn giao lại trạm trên Portal 3
  const [orderToReportIncident, setOrderToReportIncident] = useState<AdminOrderDetail | null>(null);
  const [incidentReason, setIncidentReason] = useState<string>('');
  const [incidentError, setIncidentError] = useState<string | null>(null);

  // Tab chế độ xem: đơn cần xử lý hiện tại ('active') hoặc lịch sử đơn đã bàn giao/giao ('history')
  const [activeTab, setActiveTab] = useState<'active' | 'history'>('active');
  const [historyOrders, setHistoryOrders] = useState<AdminOrderDetail[]>([]);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyStatusFilter, setHistoryStatusFilter] = useState<string>('ALL');
  const [historyPage, setHistoryPage] = useState<number>(0);
  const [historyTotalPages, setHistoryTotalPages] = useState<number>(1);
  const [selectedHistoryOrder, setSelectedHistoryOrder] = useState<AdminOrderDetail | null>(null);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (targetStatus === 'shipping') {
        // Portal 3: Tải song song đơn đang trên đường giao ('shipping') và đơn đã gán chờ xuất bến ('shipped')
        const [shippingRes, shippedRes] = await Promise.all([
          demoLogisticsController.getDemoOrders('shipping', 0, 50),
          demoLogisticsController.getDemoOrders('shipped', 0, 50),
        ]);
        setOrders(shippingRes?.data?.content || []);
        setAssignedShippedOrders(shippedRes?.data?.content || []);
      } else {
        const res = await demoLogisticsController.getDemoOrders(targetStatus, 0, 50);
        setOrders(res?.data?.content || []);
        setAssignedShippedOrders([]);
      }
    } catch (err: any) {
      setOrders([]);
      setAssignedShippedOrders([]);
      const errMsg = err?.response?.data?.message || err?.message || 'Không thể tải danh sách đơn hàng.';
      setError(errMsg);
    } finally {
      setLoading(false);
    }
  }, [targetStatus]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  // Nạp lịch sử đơn hàng đã xử lý/đã giao theo vai trò của từng Portal
  const fetchHistoryOrders = useCallback(async () => {
    setLoadingHistory(true);
    setHistoryError(null);
    try {
      const res = await demoLogisticsController.getDemoOrderHistory(
        historyStatusFilter,
        historyPage,
        10
      );
      if (res && res.data) {
        setHistoryOrders(res.data.content || []);
        setHistoryTotalPages(res.data.totalPages || 1);
      } else {
        setHistoryOrders([]);
        setHistoryTotalPages(1);
      }
    } catch (err: any) {
      setHistoryOrders([]);
      const errMsg =
        err?.response?.data?.message || err?.message || 'Không thể tải lịch sử đơn hàng.';
      setHistoryError(errMsg);
    } finally {
      setLoadingHistory(false);
    }
  }, [historyStatusFilter, historyPage]);

  useEffect(() => {
    if (activeTab === 'history') {
      fetchHistoryOrders();
    }
  }, [activeTab, fetchHistoryOrders]);

  // Nạp danh sách tài xế giao hàng (GHN_SHIPPER) và kiểm tra xung đột tuyến tỉnh nếu có orderId
  const fetchShippers = useCallback(
    async (orderId?: number): Promise<DemoShipperOption[]> => {
      if (targetStatus !== 'shipped') return [];
      setLoadingShippers(true);
      try {
        const res = await demoLogisticsController.getAvailableShippers(orderId);
        const list = res?.data || [];
        setShippers(list);
        return list;
      } catch (err) {
        console.error('Lỗi khi nạp danh sách tài xế giao hàng:', err);
        return [];
      } finally {
        setLoadingShippers(false);
      }
    },
    [targetStatus]
  );

  useEffect(() => {
    fetchShippers();
  }, [fetchShippers]);

  const handleUpdateStatus = useCallback(
    async (orderId: number, nextStatus: string, note?: string, shipperId?: number) => {
      setUpdatingId(orderId);
      try {
        const res = await demoLogisticsController.updateOrderStatus(orderId, {
          status: nextStatus,
          note: note || `Cập nhật trạng thái từ Portal Logistics sang ${nextStatus.toUpperCase()}`,
          shipperId,
        });
        if (res && res.data) {
          await fetchOrders();
          return true;
        }
        return false;
      } catch (err) {
        console.error('Lỗi khi cập nhật trạng thái đơn hàng logistics:', err);
        return false;
      } finally {
        setUpdatingId(null);
      }
    },
    [fetchOrders]
  );

  const handleOpenAssignModal = useCallback(
    async (order: AdminOrderDetail) => {
      setOrderToAssign(order);
      setSelectedShipperId(null);
      const latestShippers = await fetchShippers(order.id);
      const sourceList = latestShippers.length > 0 ? latestShippers : shippers;
      // Ưu tiên chọn sẵn tài xế đang gán cho đơn này nếu hợp lệ, nếu không chọn tài xế rảnh đầu tiên
      const currentAssigned = order.assignedShipper?.id
        ? sourceList.find((s) => s.id === order.assignedShipper?.id && s.available !== false)
        : undefined;
      const firstAvailable = currentAssigned || sourceList.find((s) => s.available !== false);
      setSelectedShipperId(firstAvailable?.id ?? null);
    },
    [fetchShippers, shippers]
  );

  const handleCloseAssignModal = useCallback(() => {
    setOrderToAssign(null);
    setSelectedShipperId(null);
  }, []);

  // Chuyển đổi giữa tab đơn hiện hành và tab lịch sử đơn đã bàn giao/giao
  const handleTabChange = useCallback((tab: 'active' | 'history') => {
    setActiveTab(tab);
  }, []);

  // Thay đổi bộ lọc trạng thái trong tab lịch sử và đưa phân trang về trang đầu
  const handleHistoryStatusFilterChange = useCallback((status: string) => {
    setHistoryStatusFilter(status);
    setHistoryPage(0);
  }, []);

  // Mở / đóng modal xem chi tiết đơn hàng trong tab lịch sử (không hiển thị bản đồ GPS)
  const handleOpenHistoryDetailModal = useCallback((order: AdminOrderDetail) => {
    setSelectedHistoryOrder(order);
  }, []);

  const handleCloseHistoryDetailModal = useCallback(() => {
    setSelectedHistoryOrder(null);
  }, []);

  // Portal 2: Phân công tài xế cho đơn 'shipped' (giữ nguyên status 'shipped' để Shipper tự bấm xuất bến ở Portal 3)
  const handleConfirmAssignAndShip = useCallback(async () => {
    if (!orderToAssign || !selectedShipperId) return;
    const assigned = shippers.find((s) => s.id === selectedShipperId);
    const note = assigned
      ? `Điều phối GHN đã phân công kiện hàng cho tài xế ${assigned.name}${assigned.phoneNumber ? ` (${assigned.phoneNumber})` : ''} (Chờ Shipper xuất bến)`
      : 'Điều phối GHN đã phân công tài xế giao hàng (Chờ Shipper xuất bến)';
    setUpdatingId(orderToAssign.id);
    try {
      const res = await demoLogisticsController.assignShipper(
        orderToAssign.id,
        selectedShipperId,
        note
      );
      if (res && res.data) {
        handleCloseAssignModal();
        await Promise.all([fetchOrders(), fetchShippers()]);
      }
    } catch (err) {
      console.error('Lỗi khi phân công tài xế cho đơn hàng:', err);
    } finally {
      setUpdatingId(null);
    }
  }, [orderToAssign, selectedShipperId, shippers, handleCloseAssignModal, fetchOrders, fetchShippers]);

  // Portal 3: Gom nhóm các đơn 'shipped' đã bàn giao cho Shipper theo từng Tỉnh/Thành phố
  const shippedProvinceGroups = useMemo<ShippedProvinceGroup[]>(() => {
    if (assignedShippedOrders.length === 0) return [];
    const map = new Map<string, ShippedProvinceGroup>();
    for (const ord of assignedShippedOrders) {
      const { key, label } = buildProvinceGroupKey(ord);
      const existing = map.get(key);
      const amount = Number(ord.finalAmount || 0);
      if (existing) {
        existing.orders.push(ord);
        existing.totalAmount += amount;
      } else {
        map.set(key, {
          provinceKey: key,
          provinceLabel: label,
          orders: [ord],
          totalAmount: amount,
        });
      }
    }
    return Array.from(map.values());
  }, [assignedShippedOrders]);

  // Portal 3: Shipper bấm xuất bến 1 lượt cho toàn bộ đơn cùng Tỉnh/Thành phố
  const handleBatchStartDelivery = useCallback(
    async (provinceKey: string, orderIds: number[], provinceLabel: string) => {
      if (!orderIds || orderIds.length === 0) return;
      setBatchStartingKey(provinceKey);
      try {
        const note = `Shipper GHN đã nhận hàng và xuất bến đi giao chuyến [${provinceLabel}] (${orderIds.length} đơn)`;
        const res = await demoLogisticsController.batchStartDelivery(orderIds, note);
        if (res && res.data) {
          await fetchOrders();
        }
      } catch (err) {
        console.error('Lỗi khi xuất bến đi giao 1 lượt:', err);
      } finally {
        setBatchStartingKey(null);
      }
    },
    [fetchOrders]
  );

  // Portal 3: Mở modal báo sự cố dọc đường để bàn giao đơn về trạm ('shipped')
  const handleOpenIncidentModal = useCallback((order: AdminOrderDetail) => {
    setOrderToReportIncident(order);
    setIncidentReason('');
    setIncidentError(null);
  }, []);

  const handleCloseIncidentModal = useCallback(() => {
    setOrderToReportIncident(null);
    setIncidentReason('');
    setIncidentError(null);
  }, []);

  const handleIncidentReasonChange = useCallback((val: string) => {
    setIncidentReason(val);
    if (val.trim()) {
      setIncidentError(null);
    }
  }, []);

  const handleConfirmReturnToStation = useCallback(async () => {
    if (!orderToReportIncident) return;
    const trimmed = incidentReason.trim();
    if (!trimmed) {
      setIncidentError('Vui lòng nhập hoặc chọn lý do sự cố trước khi trả đơn về trạm.');
      return;
    }
    setUpdatingId(orderToReportIncident.id);
    setIncidentError(null);
    try {
      const res = await demoLogisticsController.returnToStation(orderToReportIncident.id, trimmed);
      if (res && res.data) {
        handleCloseIncidentModal();
        await fetchOrders();
      }
    } catch (err: any) {
      const errMsg =
        err?.response?.data?.message || err?.message || 'Không thể báo sự cố trả đơn về trạm.';
      setIncidentError(errMsg);
    } finally {
      setUpdatingId(null);
    }
  }, [orderToReportIncident, incidentReason, handleCloseIncidentModal, fetchOrders]);

  const formatCurrency = useCallback((val?: number) => {
    if (val === undefined || val === null) return '0 ₫';
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val);
  }, []);

  const formatDate = useCallback((dateStr?: string) => {
    if (!dateStr) return '---';
    return new Date(dateStr).toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }, []);

  // Tự động cập nhật tiến độ xe di chuyển mỗi 2 giây khi đang ở màn hình giao hàng (shipping)
  useEffect(() => {
    if (targetStatus !== 'shipping' || orders.length === 0) {
      return;
    }

    const timer = setInterval(() => {
      setProgressTick((prev) => prev + 1);
    }, 2000);

    return () => clearInterval(timer);
  }, [targetStatus, orders.length]);

  // Lắng nghe sự kiện WebSocket /topic/orders để tự động đồng bộ danh sách đơn trên Cổng Logistics
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOrdersUpdated = () => {
      fetchOrders();
      if (activeTab === 'history') {
        fetchHistoryOrders();
      }
    };
    window.addEventListener('orders_updated', handleOrdersUpdated);
    return () => window.removeEventListener('orders_updated', handleOrdersUpdated);
  }, [fetchOrders, activeTab, fetchHistoryOrders]);

  /**
   * Tính toán phần trăm tiến độ di chuyển thực tế của một đơn hàng dựa trên tọa độ thật
   */
  const getOrderProgress = useCallback((order: AdminOrderDetail): number => {
    const distKm = calculateOrderDistanceKm(
      order.gpsLatitude || order.shippingAddress?.latitude,
      order.gpsLongitude || order.shippingAddress?.longitude
    );
    return calculateRealTimeProgress(order.status, order.updatedAt, distKm);
  }, []);

  return {
    orders,
    assignedShippedOrders,
    shippedProvinceGroups,
    batchStartingKey,
    handleBatchStartDelivery,
    loading,
    updatingId,
    error,
    refetch: fetchOrders,
    handleUpdateStatus,
    getOrderProgress,
    shippers,
    loadingShippers,
    orderToAssign,
    selectedShipperId,
    setSelectedShipperId,
    handleOpenAssignModal,
    handleCloseAssignModal,
    handleConfirmAssignAndShip,
    orderToReportIncident,
    incidentReason,
    incidentError,
    handleOpenIncidentModal,
    handleCloseIncidentModal,
    handleIncidentReasonChange,
    handleConfirmReturnToStation,
    activeTab,
    handleTabChange,
    historyOrders,
    loadingHistory,
    historyError,
    historyStatusFilter,
    handleHistoryStatusFilterChange,
    historyPage,
    historyTotalPages,
    setHistoryPage,
    refetchHistory: fetchHistoryOrders,
    selectedHistoryOrder,
    handleOpenHistoryDetailModal,
    handleCloseHistoryDetailModal,
    formatCurrency,
    formatDate,
  };
}
