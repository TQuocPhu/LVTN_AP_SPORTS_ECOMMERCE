import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { customerOrderController } from '../controllers/customer-order-controller';
import { Order, OrderStatus } from '../types';
import { appAlert } from '../context/AlertContext';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { subscribeOrderRealtime } from '../services/orderRealtimeSocket';
import {
  getMobileOrderStatusBadge,
  MOBILE_PAYMENT_METHOD_FILTERS,
  MOBILE_PAYMENT_STATUS_FILTERS,
} from '../constants/order-status';
import {
  MIN_MOBILE_RETURN_REASON_LENGTH,
  MOBILE_RETURN_REASON_PRESETS,
  resolveMobileReturnEligibility,
} from '../utils/orderReturn';

export interface StatusTab {
  key: string;
  label: string;
}

export const STATUS_TABS: StatusTab[] = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'pending', label: 'Chờ xử lý' },
  { key: 'confirmed', label: 'Đã xác nhận' },
  { key: 'shipping', label: 'Đang giao' },
  { key: 'delivered', label: 'Đã nhận' },
  { key: 'completed', label: 'Hoàn tất' },
  { key: 'returned', label: 'Trả hàng' },
  { key: 'cancelled', label: 'Đã hủy' },
];

export const useCustomerOrders = () => {
  const { isAuthenticated } = useAuth();
  const { refreshCart } = useCart();
  const [activeTab, setActiveTab] = useState<string>('ALL');
  const [paymentMethod, setPaymentMethod] = useState<string>('ALL');
  const [paymentStatus, setPaymentStatus] = useState<string>('ALL');
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState<boolean>(isAuthenticated);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [reorderingCode, setReorderingCode] = useState<string | null>(null);
  const isReorderingRef = useRef<boolean>(false);
  const [returningCode, setReturningCode] = useState<string | null>(null);
  const [returnModalState, setReturnModalState] = useState<{
    visible: boolean;
    order: Order | null;
    reason: string;
    reasonError: string | null;
    eligibilityNote: string | null;
  }>({
    visible: false,
    order: null,
    reason: '',
    reasonError: null,
    eligibilityNote: null,
  });
  const [reorderModalState, setReorderModalState] = useState<{
    visible: boolean;
    orderCode: string;
    summaryMessage?: string;
    addedItems: string[];
    adjustedItems: string[];
    skippedItems: string[];
    hasUsableCartItem: boolean;
    statusVariant: 'error' | 'warning' | 'success';
    errorMessage: string | null;
  }>({
    visible: false,
    orderCode: '',
    summaryMessage: undefined,
    addedItems: [],
    adjustedItems: [],
    skippedItems: [],
    hasUsableCartItem: false,
    statusVariant: 'success',
    errorMessage: null,
  });

  const fetchOrders = useCallback(async () => {
    if (!isAuthenticated) {
      setOrders([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      const res = await customerOrderController.getMyOrders(
        activeTab,
        0,
        50,
        paymentMethod,
        paymentStatus
      );
      const data = res.data;
      if (Array.isArray(data)) {
        setOrders(data);
      } else if (data && Array.isArray(data.content)) {
        setOrders(data.content);
      } else {
        setOrders([]);
      }
    } catch (err) {
      console.error('Lỗi khi tải đơn hàng:', err);
      setOrders([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeTab, paymentMethod, paymentStatus, isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated) {
      setLoading(true);
      fetchOrders();
    } else {
      setOrders([]);
      setLoading(false);
    }
  }, [fetchOrders, isAuthenticated]);

  // Lắng nghe WebSocket /topic/orders để tự động cập nhật danh sách đơn hàng trên Mobile App
  useEffect(() => {
    if (!isAuthenticated) return;
    const unsubscribe = subscribeOrderRealtime(() => {
      fetchOrders();
    });
    return unsubscribe;
  }, [isAuthenticated, fetchOrders]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchOrders();
  }, [fetchOrders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (activeTab !== 'ALL' && o.status !== activeTab) return false;
      if (
        paymentMethod !== 'ALL' &&
        (o.paymentMethod || 'COD').toUpperCase() !== paymentMethod
      ) {
        return false;
      }
      if (
        paymentStatus !== 'ALL' &&
        (o.paymentStatus || 'pending').toLowerCase() !== paymentStatus
      ) {
        return false;
      }
      return true;
    });
  }, [orders, activeTab, paymentMethod, paymentStatus]);

  const getStatusBadge = useCallback((status: OrderStatus | string) => {
    return getMobileOrderStatusBadge(status);
  }, []);

  /**
   * Kiểm tra đơn hàng có đủ điều kiện hiển thị nút "Mua lại" trên Mobile hay không
   */
  const canReorder = useCallback((order: Order): boolean => {
    const status = String(order?.status || '').toLowerCase();
    return ['delivered', 'completed', 'cancelled', 'returned', 'payment_failed'].includes(status);
  }, []);

  /**
   * Đánh giá điều kiện trả hàng trong hạn 7 ngày của từng đơn hàng
   */
  const getReturnEligibility = useCallback((order: Order) => {
    return resolveMobileReturnEligibility(order);
  }, []);

  const handleOpenReturnModal = useCallback((order: Order) => {
    const eligibility = resolveMobileReturnEligibility(order);
    setReturnModalState({
      visible: true,
      order,
      reason: '',
      reasonError: null,
      eligibilityNote: eligibility.note,
    });
  }, []);

  const handleCloseReturnModal = useCallback(() => {
    setReturnModalState((prev) => ({ ...prev, visible: false, reasonError: null }));
  }, []);

  const handleChangeReturnReason = useCallback((reason: string) => {
    setReturnModalState((prev) => ({ ...prev, reason, reasonError: null }));
  }, []);

  const handleSelectReturnPreset = useCallback((preset: string) => {
    setReturnModalState((prev) => ({ ...prev, reason: preset, reasonError: null }));
  }, []);

  const handleSubmitReturnOrder = useCallback(async () => {
    const targetOrder = returnModalState.order;
    if (!targetOrder?.orderCode) return;
    const trimmed = returnModalState.reason.trim();
    if (trimmed.length < MIN_MOBILE_RETURN_REASON_LENGTH) {
      setReturnModalState((prev) => ({
        ...prev,
        reasonError: `Vui lòng nhập lý do trả hàng (tối thiểu ${MIN_MOBILE_RETURN_REASON_LENGTH} ký tự).`,
      }));
      return;
    }

    try {
      setReturningCode(targetOrder.orderCode);
      const res = await customerOrderController.returnOrder(targetOrder.orderCode, trimmed);
      if (res?.data) {
        setOrders((prev) =>
          prev.map((o) => (o.orderCode === targetOrder.orderCode ? res.data : o))
        );
      }
      setReturnModalState({
        visible: false,
        order: null,
        reason: '',
        reasonError: null,
        eligibilityNote: null,
      });
      appAlert('Thành công', `Đã gửi yêu cầu trả hàng / hoàn tiền cho đơn #${targetOrder.orderCode}.`);
      fetchOrders();
    } catch (err: any) {
      appAlert('Lỗi', err?.response?.data?.message || 'Không thể gửi yêu cầu trả hàng.');
    } finally {
      setReturningCode(null);
    }
  }, [returnModalState, fetchOrders]);

  /**
   * Đóng Modal kết quả Mua lại đơn hàng
   */
  const handleCloseReorderModal = useCallback(() => {
    setReorderModalState((prev) => ({ ...prev, visible: false }));
  }, []);

  /**
   * Mua lại toàn bộ sản phẩm của đơn hàng và hiển thị Modal chi tiết từng món
   */
  const handleReorder = useCallback(
    async (orderCode: string) => {
      if (!orderCode || isReorderingRef.current) return;
      try {
        isReorderingRef.current = true;
        setReorderingCode(orderCode);
        const res = await customerOrderController.reorderOrder(orderCode);
        const result = res?.data;

        await refreshCart();

        if (!result) {
          setReorderModalState({
            visible: true,
            orderCode,
            summaryMessage: undefined,
            addedItems: [],
            adjustedItems: [],
            skippedItems: [],
            hasUsableCartItem: false,
            statusVariant: 'error',
            errorMessage: 'Không nhận được phản hồi mua lại đơn hàng. Vui lòng thử lại.',
          });
          return;
        }

        const addedItems = result.addedItems || [];
        const adjustedItems = result.adjustedItems || [];
        const skippedItems = result.skippedItems || [];
        const hasUsableCartItem = result.addedCount > 0 || adjustedItems.length > 0;
        const statusVariant = !hasUsableCartItem
          ? 'error'
          : adjustedItems.length > 0 || skippedItems.length > 0
          ? 'warning'
          : 'success';

        setReorderModalState({
          visible: true,
          orderCode: result.orderCode || orderCode,
          summaryMessage: result.message,
          addedItems,
          adjustedItems,
          skippedItems,
          hasUsableCartItem,
          statusVariant,
          errorMessage: null,
        });
      } catch (err: any) {
        const msg =
          err?.response?.data?.message ||
          err?.message ||
          'Không thể mua lại đơn hàng này lúc này.';
        setReorderModalState({
          visible: true,
          orderCode,
          summaryMessage: undefined,
          addedItems: [],
          adjustedItems: [],
          skippedItems: [],
          hasUsableCartItem: false,
          statusVariant: 'error',
          errorMessage: msg,
        });
      } finally {
        isReorderingRef.current = false;
        setReorderingCode(null);
      }
    },
    [refreshCart]
  );

  return {
    activeTab,
    setActiveTab,
    paymentMethod,
    setPaymentMethod,
    paymentStatus,
    setPaymentStatus,
    paymentMethodFilters: MOBILE_PAYMENT_METHOD_FILTERS,
    paymentStatusFilters: MOBILE_PAYMENT_STATUS_FILTERS,
    orders,
    filteredOrders,
    loading,
    refreshing,
    onRefresh,
    getStatusBadge,
    reorderingCode,
    reorderModalState,
    canReorder,
    handleReorder,
    handleCloseReorderModal,
    getReturnEligibility,
    returningCode,
    returnModalState,
    returnReasonPresets: MOBILE_RETURN_REASON_PRESETS,
    handleOpenReturnModal,
    handleCloseReturnModal,
    handleChangeReturnReason,
    handleSelectReturnPreset,
    handleSubmitReturnOrder,
  };
};
