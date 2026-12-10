import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { OrderResponse, ReorderResponse } from '@/types/order';
import { DeliveryReview } from '@/types/delivery-review';
import { customerOrderController } from '@/controllers/customer-order-controller';
import { orderController } from '@/controllers/order-controller';
import { useCart } from '@/context/CartContext';
import { useRequireCustomerAuth } from '@/hooks/useRequireCustomerAuth';
import { useDebouncedSearch } from '@/hooks/useDebouncedSearch';
import { useOrderInvoiceModal } from '@/hooks/useOrderInvoiceModal';
import { calculateRealTimeProgress } from '@/utils/logistics-sync';
import { calculateOrderDistanceKm } from '@/utils/geo-distance';
import { canRetryVNPayOrder } from '@/utils/vnpay-retry';
import {
  CUSTOMER_PAYMENT_METHOD_OPTIONS,
  CUSTOMER_PAYMENT_STATUS_OPTIONS,
  getCustomerPaymentMethodMeta,
  getCustomerPaymentStatusMeta,
} from '@/constants/customer-order-status';

export type CustomerOrderStatusTab =
  | 'ALL'
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'shipped'
  | 'shipping'
  | 'delivered'
  | 'completed'
  | 'cancelled'
  | 'returned';

export const RETURN_REASON_PRESETS: string[] = [
  'Sản phẩm không vừa size / kích cỡ',
  'Sản phẩm bị lỗi kỹ thuật hoặc hư hỏng',
  'Shop giao sai mẫu mã / sai màu sắc',
  'Sản phẩm không giống mô tả',
];

const RETURN_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const MIN_RETURN_REASON_LENGTH = 5;

export function useCustomerOrders() {
  useRequireCustomerAuth();
  const router = useRouter();
  const { refreshCart } = useCart();
  const invoiceModal = useOrderInvoiceModal();
  const [orders, setOrders] = useState<OrderResponse[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<CustomerOrderStatusTab>('ALL');
  const [paymentMethod, setPaymentMethod] = useState<string>('ALL');
  const [paymentStatus, setPaymentStatus] = useState<string>('ALL');
  const { keyword, debouncedKeyword, setKeyword } = useDebouncedSearch('', 400);
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [sortBy, setSortBy] = useState<string>('createdAt');
  const [sortDir, setSortDir] = useState<string>('DESC');
  const [page, setPage] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [selectedOrder, setSelectedOrder] = useState<OrderResponse | null>(null);
  const [selectedOrderProgress, setSelectedOrderProgress] = useState<number>(0);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState<boolean>(false);
  const [updatingCode, setUpdatingCode] = useState<string | null>(null);
  // Mã đơn hàng đang khởi tạo lại liên kết thanh toán VNPay (chống bấm trùng)
  const [retryingCode, setRetryingCode] = useState<string | null>(null);
  // Mã đơn hàng đang thực hiện mua lại vào giỏ hàng (chống bấm trùng)
  const [reorderingCode, setReorderingCode] = useState<string | null>(null);
  const isReorderingRef = useRef<boolean>(false);
  // Trạng thái Modal tóm tắt chi tiết kết quả Mua lại đơn hàng (thay cho toastr)
  const [reorderModalState, setReorderModalState] = useState<{
    isOpen: boolean;
    orderCode: string;
    result: ReorderResponse | null;
    errorMessage: string | null;
    addedItems: string[];
    adjustedItems: string[];
    skippedItems: string[];
    hasUsableCartItem: boolean;
    statusVariant: 'error' | 'warning' | 'success';
  }>({
    isOpen: false,
    orderCode: '',
    result: null,
    errorMessage: null,
    addedItems: [],
    adjustedItems: [],
    skippedItems: [],
    hasUsableCartItem: false,
    statusVariant: 'success',
  });
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Modal xác nhận hủy / trả hàng / hoàn tất đơn
  const [actionModal, setActionModal] = useState<{
    type: 'cancel' | 'return' | 'complete' | null;
    order: OrderResponse | null;
    reason: string;
  }>({ type: null, order: null, reason: '' });
  const [actionReasonError, setActionReasonError] = useState<string | null>(null);

  // Quản lý modal đánh giá chất lượng giao hàng & shipper sau khi hoàn tất đơn hàng
  const [deliveryReviewOrder, setDeliveryReviewOrder] = useState<OrderResponse | null>(null);
  const [isDeliveryReviewModalOpen, setIsDeliveryReviewModalOpen] = useState<boolean>(false);

  // Cập nhật tiến trình xe giao hàng mỗi 2 giây khi đang mở modal chi tiết đơn hàng
  useEffect(() => {
    if (!isDetailModalOpen || !selectedOrder) {
      setSelectedOrderProgress(0);
      return;
    }

    const updateProgress = () => {
      const distKm = calculateOrderDistanceKm(
        selectedOrder.gpsLatitude || selectedOrder.shippingAddress?.latitude,
        selectedOrder.gpsLongitude || selectedOrder.shippingAddress?.longitude
      );
      setSelectedOrderProgress(
        calculateRealTimeProgress(selectedOrder.status, selectedOrder.updatedAt, distKm)
      );
    };

    updateProgress();
    if (selectedOrder.status?.toLowerCase() !== 'shipping') {
      return;
    }

    const interval = setInterval(updateProgress, 2000);
    return () => clearInterval(interval);
  }, [isDetailModalOpen, selectedOrder]);

  const fetchOrders = useCallback(async () => {
    try {
      setLoading(true);
      const res = await customerOrderController.getMyOrders(
        activeTab,
        debouncedKeyword,
        sortBy,
        sortDir,
        page,
        10,
        startDate,
        endDate,
        paymentMethod,
        paymentStatus
      );
      if (res && res.data) {
        setOrders(res.data.content || []);
        setTotalPages(res.data.totalPages || 1);
      }
    } catch (err: any) {
      console.error('Lỗi nạp danh sách đơn hàng khách hàng:', err);
    } finally {
      setLoading(false);
    }
  }, [activeTab, debouncedKeyword, sortBy, sortDir, page, startDate, endDate, paymentMethod, paymentStatus]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  // Lắng nghe sự kiện WebSocket /topic/orders để tự động cập nhật danh sách và modal chi tiết đơn hàng
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOrdersUpdated = async (event: Event) => {
      const detail = (event as CustomEvent<{ orderId?: number; orderCode?: string } | null>).detail;
      fetchOrders();
      if (
        isDetailModalOpen &&
        selectedOrder?.orderCode &&
        (!detail?.orderCode || detail.orderCode === selectedOrder.orderCode)
      ) {
        try {
          const res = await customerOrderController.getOrderByCode(selectedOrder.orderCode);
          if (res && res.data) {
            setSelectedOrder(res.data);
          }
        } catch {
          // Bỏ qua lỗi cập nhật ngầm
        }
      }
    };
    window.addEventListener('orders_updated', handleOrdersUpdated);
    return () => window.removeEventListener('orders_updated', handleOrdersUpdated);
  }, [fetchOrders, isDetailModalOpen, selectedOrder?.orderCode]);

  const handleTabChange = useCallback((tab: CustomerOrderStatusTab) => {
    setActiveTab(tab);
    setPage(0);
  }, []);

  const handleOpenDetailModal = useCallback((order: OrderResponse) => {
    setSelectedOrder(order);
    setIsDetailModalOpen(true);
  }, []);

  const handleCloseDetailModal = useCallback(() => {
    setIsDetailModalOpen(false);
    setSelectedOrder(null);
  }, []);

  const handleOpenActionModal = useCallback(
    (type: 'cancel' | 'return' | 'complete', order: OrderResponse) => {
      setActionReasonError(null);
      setActionModal({ type, order, reason: '' });
    },
    []
  );

  const handleCloseActionModal = useCallback(() => {
    setActionReasonError(null);
    setActionModal({ type: null, order: null, reason: '' });
  }, []);

  const handleActionReasonChange = useCallback((reason: string) => {
    setActionReasonError(null);
    setActionModal((prev) => ({ ...prev, reason }));
  }, []);

  const handleSelectReturnReasonPreset = useCallback((preset: string) => {
    setActionReasonError(null);
    setActionModal((prev) => ({ ...prev, reason: preset }));
  }, []);

  const handleConfirmAction = useCallback(async () => {
    if (!actionModal.type || !actionModal.order) return;
    const { type, order, reason } = actionModal;
    const trimmedReason = reason.trim();

    if (type === 'return' && trimmedReason.length < MIN_RETURN_REASON_LENGTH) {
      setActionReasonError(
        `Vui lòng nhập lý do trả hàng / hoàn tiền (tối thiểu ${MIN_RETURN_REASON_LENGTH} ký tự).`
      );
      return;
    }

    try {
      setUpdatingCode(order.orderCode);
      let res;
      if (type === 'cancel') {
        res = await customerOrderController.cancelMyOrder(order.orderCode, trimmedReason);
        setToastMessage(`Đã hủy thành công đơn hàng #${order.orderCode}`);
        await refreshCart(); // Gọi refresh để update số lượng trên icon giỏ hàng
      } else if (type === 'complete') {
        res = await customerOrderController.completeMyOrder(order.orderCode);
        setToastMessage(`Đã xác nhận nhận hàng và hoàn tất đơn hàng #${order.orderCode}`);
      } else {
        res = await customerOrderController.returnMyOrder(order.orderCode, trimmedReason);
        setToastMessage(`Đã gửi yêu cầu Trả Hàng / Hoàn Tiền cho đơn #${order.orderCode}`);
      }

      if (res && res.data) {
        // Cập nhật mảng orders cục bộ
        setOrders((prev) =>
          prev.map((o) => (o.orderCode === order.orderCode ? res.data : o))
        );
        if (selectedOrder?.orderCode === order.orderCode) {
          setSelectedOrder(res.data);
        }
      }
      handleCloseActionModal();
      // Nếu vừa xác nhận nhận hàng thành công và đơn chưa có đánh giá giao hàng -> tự động mở modal đánh giá shipper
      if (type === 'complete' && res?.data && !res.data.deliveryReview) {
        setDeliveryReviewOrder(res.data);
        setIsDeliveryReviewModalOpen(true);
      }
      fetchOrders();
      setTimeout(() => setToastMessage(null), 3500);
    } catch (err: any) {
      console.error(`Lỗi thực hiện thao tác ${type}:`, err);
    } finally {
      setUpdatingCode(null);
    }
  }, [actionModal, selectedOrder, handleCloseActionModal, fetchOrders, refreshCart]);

  const canCancelOrder = useCallback((order: OrderResponse): boolean => {
    const st = String(order?.status || '').toLowerCase();
    return ['pending', 'confirmed', 'processing'].includes(st);
  }, []);

  /**
   * Đánh giá điều kiện & thông báo thời hạn Trả Hàng 7 ngày dựa trên dữ liệu Backend (fallback theo deliveredAt).
   */
  const getReturnEligibilityInfo = useCallback(
    (order: OrderResponse): { canReturn: boolean; isExpired: boolean; note: string | null } => {
      const st = String(order?.status || '').toLowerCase();
      if (st !== 'delivered' && st !== 'completed') {
        return { canReturn: false, isExpired: false, note: null };
      }

      if (typeof order.returnEligible === 'boolean') {
        return {
          canReturn: order.returnEligible,
          isExpired: !order.returnEligible,
          note: order.returnEligibilityNote || null,
        };
      }

      const deliveredIso = order.deliveredAt || order.updatedAt;
      if (!deliveredIso) {
        return {
          canReturn: st === 'delivered',
          isExpired: false,
          note: order.returnEligibilityNote || null,
        };
      }

      const deliveredTime = new Date(deliveredIso).getTime();
      if (Number.isNaN(deliveredTime)) {
        return { canReturn: st === 'delivered', isExpired: false, note: null };
      }

      const deadlineMs = deliveredTime + RETURN_WINDOW_MS;
      const withinWindow = Date.now() <= deadlineMs;
      return {
        canReturn: withinWindow,
        isExpired: !withinWindow,
        note: withinWindow
          ? 'Hỗ trợ trả hàng trong vòng 7 ngày kể từ khi giao hàng'
          : 'Đã quá thời hạn trả hàng 7 ngày kể từ ngày giao hàng',
      };
    },
    []
  );

  const canReturnOrder = useCallback(
    (order: OrderResponse): boolean => {
      return getReturnEligibilityInfo(order).canReturn;
    },
    [getReturnEligibilityInfo]
  );

  /**
   * Kiểm tra đơn hàng có đủ điều kiện hiển thị nút "Thanh Toán Lại VNPay" hay không
   * (Dùng chung helper canRetryVNPayOrder đồng bộ với Backend: đúng VNPAY, chưa paid, trong hạn 24h từ payments.created_at)
   */
  const canRetryVNPay = useCallback((order: OrderResponse): boolean => {
    return canRetryVNPayOrder(order);
  }, []);

  /**
   * Khởi tạo lại liên kết thanh toán VNPay cho đơn hàng chưa thanh toán thành công
   */
  const handleRetryVNPay = useCallback(
    async (orderCode: string) => {
      if (!orderCode || retryingCode) return;
      try {
        setRetryingCode(orderCode);
        const res = await orderController.retryVNPayPayment(orderCode);
        if (res?.data?.paymentUrl && typeof window !== 'undefined') {
          window.location.href = res.data.paymentUrl;
          return;
        }
        setToastMessage('Không thể khởi tạo liên kết thanh toán VNPay. Vui lòng thử lại.');
        setTimeout(() => setToastMessage(null), 4000);
      } catch (err: any) {
        const msg =
          err?.response?.data?.message ||
          err?.message ||
          'Không thể khởi tạo lại thanh toán VNPay cho đơn hàng này.';
        setToastMessage(msg);
        setTimeout(() => setToastMessage(null), 4000);
        fetchOrders();
      } finally {
        setRetryingCode(null);
      }
    },
    [retryingCode, fetchOrders]
  );

  const formatCurrency = useCallback((val?: number) => {
    if (val === undefined || val === null) return '0 ₫';
    return new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency: 'VND',
    }).format(val);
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

  /**
   * Kiểm tra đơn hàng có đủ điều kiện hiển thị nút "Mua Lại" hay không
   * (Đồng bộ Backend: delivered, completed, cancelled, returned, payment_failed)
   */
  const canReorder = useCallback((order: OrderResponse): boolean => {
    const status = order?.status?.toLowerCase() || '';
    return (
      ['delivered', 'completed', 'cancelled', 'returned', 'payment_failed'].includes(status) &&
      Array.isArray(order.items) &&
      order.items.length > 0
    );
  }, []);

  /**
   * Đóng Modal kết quả Mua lại đơn hàng
   */
  const handleCloseReorderModal = useCallback(() => {
    setReorderModalState((prev) => ({ ...prev, isOpen: false }));
  }, []);

  /**
   * Điều hướng sang Giỏ hàng từ Modal kết quả Mua lại
   */
  const handleGoToCartFromReorder = useCallback(() => {
    setReorderModalState((prev) => ({ ...prev, isOpen: false }));
    handleCloseDetailModal();
    router.push('/cart');
  }, [handleCloseDetailModal, router]);

  /**
   * Mua lại toàn bộ sản phẩm còn khả dụng của một đơn hàng cũ và mở 1 Modal tổng hợp chi tiết từng món
   */
  const handleReorder = useCallback(
    async (orderCode: string) => {
      if (!orderCode || isReorderingRef.current) return;
      try {
        isReorderingRef.current = true;
        setReorderingCode(orderCode);
        const res = await customerOrderController.reorderMyOrder(orderCode);
        const result = res?.data;

        // Đồng bộ lại số lượng badge giỏ hàng trên Header ngay lập tức
        await refreshCart();

        if (!result) {
          setReorderModalState({
            isOpen: true,
            orderCode,
            result: null,
            errorMessage: 'Không nhận được phản hồi mua lại đơn hàng. Vui lòng thử lại.',
            addedItems: [],
            adjustedItems: [],
            skippedItems: [],
            hasUsableCartItem: false,
            statusVariant: 'error',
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
          isOpen: true,
          orderCode: result.orderCode || orderCode,
          result,
          errorMessage: null,
          addedItems,
          adjustedItems,
          skippedItems,
          hasUsableCartItem,
          statusVariant,
        });
      } catch (err: any) {
        const msg =
          err?.response?.data?.message ||
          err?.message ||
          'Không thể mua lại đơn hàng này lúc này.';
        setReorderModalState({
          isOpen: true,
          orderCode,
          result: null,
          errorMessage: msg,
          addedItems: [],
          adjustedItems: [],
          skippedItems: [],
          hasUsableCartItem: false,
          statusVariant: 'error',
        });
      } finally {
        isReorderingRef.current = false;
        setReorderingCode(null);
      }
    },
    [refreshCart]
  );

  const handlePaymentMethodChange = useCallback((value: string) => {
    setPaymentMethod(value);
    setPage(0);
  }, []);

  const handlePaymentStatusChange = useCallback((value: string) => {
    setPaymentStatus(value);
    setPage(0);
  }, []);

  const getPaymentDisplayInfo = useCallback(
    (paymentMethod?: string, paymentStatus?: string) => ({
      methodMeta: getCustomerPaymentMethodMeta(paymentMethod),
      statusMeta: getCustomerPaymentStatusMeta(paymentStatus),
    }),
    []
  );

  // Mở modal đánh giá giao hàng & shipper cho một đơn hàng đã hoàn tất
  const handleOpenDeliveryReviewModal = useCallback((order: OrderResponse) => {
    setDeliveryReviewOrder(order);
    setIsDeliveryReviewModalOpen(true);
  }, []);

  // Đóng modal đánh giá giao hàng & shipper
  const handleCloseDeliveryReviewModal = useCallback(() => {
    setIsDeliveryReviewModalOpen(false);
    setDeliveryReviewOrder(null);
  }, []);

  // Cập nhật danh sách đơn và đơn đang xem chi tiết ngay sau khi gửi đánh giá giao hàng thành công
  const handleDeliveryReviewSuccess = useCallback(
    (review: DeliveryReview) => {
      const targetCode = deliveryReviewOrder?.orderCode;
      if (targetCode) {
        setOrders((prev) =>
          prev.map((o) =>
            o.orderCode === targetCode ? { ...o, deliveryReview: review } : o
          )
        );
        setSelectedOrder((prev) =>
          prev && prev.orderCode === targetCode
            ? { ...prev, deliveryReview: review }
            : prev
        );
      }
      setIsDeliveryReviewModalOpen(false);
      setDeliveryReviewOrder(null);
      setToastMessage('Cảm ơn bạn đã đánh giá chất lượng giao hàng!');
      setTimeout(() => setToastMessage(null), 3500);
    },
    [deliveryReviewOrder]
  );

  return {
    orders,
    loading,
    activeTab,
    paymentMethod,
    paymentStatus,
    paymentMethodOptions: CUSTOMER_PAYMENT_METHOD_OPTIONS,
    paymentStatusOptions: CUSTOMER_PAYMENT_STATUS_OPTIONS,
    handlePaymentMethodChange,
    handlePaymentStatusChange,
    keyword,
    setKeyword,
    sortBy,
    setSortBy,
    sortDir,
    setSortDir,
    page,
    totalPages,
    setPage,
    selectedOrder,
    isDetailModalOpen,
    updatingCode,
    retryingCode,
    reorderingCode,
    toastMessage,
    setToastMessage,
    actionModal,
    actionReasonError,
    returnReasonPresets: RETURN_REASON_PRESETS,
    setActionModal,
    handleTabChange,
    handleOpenDetailModal,
    handleCloseDetailModal,
    handleOpenActionModal,
    handleCloseActionModal,
    handleActionReasonChange,
    handleSelectReturnReasonPreset,
    handleConfirmAction,
    canCancelOrder,
    canReturnOrder,
    getReturnEligibilityInfo,
    deliveryReviewOrder,
    isDeliveryReviewModalOpen,
    handleOpenDeliveryReviewModal,
    handleCloseDeliveryReviewModal,
    handleDeliveryReviewSuccess,
    canRetryVNPay,
    handleRetryVNPay,
    canReorder,
    handleReorder,
    reorderModalState,
    handleCloseReorderModal,
    handleGoToCartFromReorder,
    invoiceModal,
    startDate,
    setStartDate,
    endDate,
    setEndDate,
    handleResetDates: () => {
      setStartDate('');
      setEndDate('');
      setPage(0);
    },
    refetch: fetchOrders,
    selectedOrderProgress,
    formatCurrency,
    formatDate,
    getPaymentDisplayInfo,
  };
}
