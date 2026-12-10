import { useState, useEffect, useCallback, useRef } from 'react';
import { appAlert } from '../context/AlertContext';
import { useCart } from '../context/CartContext';
import { customerOrderController } from '../controllers/customer-order-controller';
import { DeliveryReview, Order } from '../types';
import { subscribeOrderRealtime } from '../services/orderRealtimeSocket';
import {
  MIN_MOBILE_RETURN_REASON_LENGTH,
  MOBILE_RETURN_REASON_PRESETS,
  resolveMobileReturnEligibility,
} from '../utils/orderReturn';
import {
  getMobileOrderStatusBadge,
  getMobilePaymentMethodLabel,
  getMobilePaymentStatusBadge,
} from '../constants/order-status';

export const useOrderDetail = (orderIdentifier: string) => {
  const { refreshCart } = useCart();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [reordering, setReordering] = useState<boolean>(false);
  const isReorderingRef = useRef<boolean>(false);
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
  const [isMapInteracting, setIsMapInteracting] = useState<boolean>(false);
  const [isDeliveryReviewModalOpen, setIsDeliveryReviewModalOpen] = useState<boolean>(false);
  const [returnModalVisible, setReturnModalVisible] = useState<boolean>(false);
  const [returnReason, setReturnReason] = useState<string>('');
  const [returnReasonError, setReturnReasonError] = useState<string | null>(null);
  const [returning, setReturning] = useState<boolean>(false);

  const fetchOrderDetail = useCallback(() => {
    setLoading(true);
    customerOrderController
      .getOrderByCode(orderIdentifier)
      .then((res) => {
        setOrder(res.data);
      })
      .catch((err) => {
        console.error('Lỗi khi tải chi tiết đơn hàng:', err);
      })
      .finally(() => setLoading(false));
  }, [orderIdentifier]);

  useEffect(() => {
    fetchOrderDetail();
  }, [fetchOrderDetail]);

  // Lắng nghe WebSocket /topic/orders để tự động cập nhật chi tiết đơn hàng trên Mobile App
  useEffect(() => {
    if (!orderIdentifier) return;
    const unsubscribe = subscribeOrderRealtime((event) => {
      if (!event.orderCode || event.orderCode === orderIdentifier) {
        customerOrderController
          .getOrderByCode(orderIdentifier)
          .then((res) => {
            setOrder(res.data);
          })
          .catch(() => {
            // Bỏ qua lỗi cập nhật ngầm
          });
      }
    });
    return unsubscribe;
  }, [orderIdentifier]);

  const handleCompleteOrder = useCallback(() => {
    if (!order) return;
    appAlert(
      'Xác nhận đã nhận hàng',
      'Bạn đã nhận được toàn bộ kiện hàng và hài lòng với chất lượng sản phẩm?',
      [
        { text: 'Chưa', style: 'cancel' },
        {
          text: 'Xác nhận hoàn tất',
          onPress: async () => {
            try {
              setActionLoading(true);
              const res = await customerOrderController.completeOrder(order.orderCode);
              setOrder(res.data);
              if (!res.data?.deliveryReview) {
                // Trì hoãn nhẹ 250ms để Modal xác nhận của AlertContext đóng hẳn trên iOS/Android trước khi mở Modal đánh giá giao hàng
                setTimeout(() => {
                  setIsDeliveryReviewModalOpen(true);
                }, 250);
              } else {
                appAlert('Thành công', 'Đơn hàng đã được xác nhận hoàn tất!');
              }
            } catch (err: any) {
              appAlert('Lỗi', err?.response?.data?.message || 'Không thể cập nhật đơn hàng.');
            } finally {
              setActionLoading(false);
            }
          },
        },
      ]
    );
  }, [order]);

  const handleCancelOrder = useCallback(() => {
    if (!order) return;
    appAlert(
      'Hủy đơn hàng',
      'Bạn có chắc chắn muốn hủy đơn hàng này không?',
      [
        { text: 'Không', style: 'cancel' },
        {
          text: 'Hủy đơn',
          style: 'destructive',
          onPress: async () => {
            try {
              setActionLoading(true);
              const res = await customerOrderController.cancelOrder(
                order.orderCode,
                'Khách hàng yêu cầu hủy trên mobile'
              );
              setOrder(res.data);
              appAlert('Đã hủy', 'Đơn hàng đã được hủy thành công.');
            } catch (err: any) {
              appAlert('Lỗi', err?.response?.data?.message || 'Không thể hủy đơn hàng.');
            } finally {
              setActionLoading(false);
            }
          },
        },
      ]
    );
  }, [order]);

  const canReview = !!(order && (order.status === 'delivered' || order.status === 'completed'));
  const canComplete = !!(order && order.status === 'delivered');
  const canCancel = !!(order && (order.status === 'pending' || order.status === 'confirmed'));
  const canReorder = !!(
    order &&
    ['delivered', 'completed', 'cancelled', 'returned', 'payment_failed'].includes(
      String(order.status || '').toLowerCase()
    )
  );
  const returnEligibility = resolveMobileReturnEligibility(order);
  const canReturn = returnEligibility.canReturn;
  const orderStatusBadge = getMobileOrderStatusBadge(order?.status);
  const paymentStatusBadge = getMobilePaymentStatusBadge(order?.paymentStatus);
  const paymentMethodLabel = getMobilePaymentMethodLabel(order?.paymentMethod);

  const handleCloseReorderModal = useCallback(() => {
    setReorderModalState((prev) => ({ ...prev, visible: false }));
  }, []);

  /**
   * Mua lại các sản phẩm từ đơn hàng đang xem và mở Modal kết quả chi tiết
   */
  const handleReorder = useCallback(async () => {
    if (!order?.orderCode || isReorderingRef.current) return;
    const targetCode = order.orderCode;
    try {
      isReorderingRef.current = true;
      setReordering(true);
      const res = await customerOrderController.reorderOrder(targetCode);
      const result = res?.data;

      await refreshCart();

      if (!result) {
        setReorderModalState({
          visible: true,
          orderCode: targetCode,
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
        orderCode: result.orderCode || targetCode,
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
        orderCode: targetCode,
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
      setReordering(false);
    }
  }, [order, refreshCart]);

  const handleDeliveryReviewSubmitted = useCallback((review: DeliveryReview) => {
    setOrder((prev) => (prev ? { ...prev, deliveryReview: review } : prev));
  }, []);

  const handleOpenReturnModal = useCallback(() => {
    setReturnReason('');
    setReturnReasonError(null);
    setReturnModalVisible(true);
  }, []);

  const handleCloseReturnModal = useCallback(() => {
    setReturnModalVisible(false);
    setReturnReasonError(null);
  }, []);

  const handleChangeReturnReason = useCallback((val: string) => {
    setReturnReasonError(null);
    setReturnReason(val);
  }, []);

  const handleSelectReturnPreset = useCallback((preset: string) => {
    setReturnReasonError(null);
    setReturnReason(preset);
  }, []);

  const handleSubmitReturnOrder = useCallback(async () => {
    if (!order?.orderCode) return;
    const trimmed = returnReason.trim();
    if (trimmed.length < MIN_MOBILE_RETURN_REASON_LENGTH) {
      setReturnReasonError(
        `Vui lòng nhập lý do trả hàng (tối thiểu ${MIN_MOBILE_RETURN_REASON_LENGTH} ký tự).`
      );
      return;
    }
    try {
      setReturning(true);
      const res = await customerOrderController.returnOrder(order.orderCode, trimmed);
      if (res?.data) {
        setOrder(res.data);
      }
      setReturnModalVisible(false);
      appAlert('Thành công', `Đã gửi yêu cầu trả hàng / hoàn tiền cho đơn #${order.orderCode}.`);
    } catch (err: any) {
      appAlert('Lỗi', err?.response?.data?.message || 'Không thể gửi yêu cầu trả hàng.');
    } finally {
      setReturning(false);
    }
  }, [order, returnReason]);

  return {
    order,
    loading,
    actionLoading,
    reordering,
    reorderModalState,
    isMapInteracting,
    setIsMapInteracting,
    isDeliveryReviewModalOpen,
    setIsDeliveryReviewModalOpen,
    handleDeliveryReviewSubmitted,
    canReview,
    canComplete,
    canCancel,
    canReorder,
    canReturn,
    returnEligibility,
    returnModalVisible,
    returnReason,
    returnReasonError,
    returning,
    returnReasonPresets: MOBILE_RETURN_REASON_PRESETS,
    handleOpenReturnModal,
    handleCloseReturnModal,
    handleChangeReturnReason,
    handleSelectReturnPreset,
    handleSubmitReturnOrder,
    orderStatusBadge,
    paymentStatusBadge,
    paymentMethodLabel,
    fetchOrderDetail,
    handleCompleteOrder,
    handleCancelOrder,
    handleReorder,
    handleCloseReorderModal,
  };
};
