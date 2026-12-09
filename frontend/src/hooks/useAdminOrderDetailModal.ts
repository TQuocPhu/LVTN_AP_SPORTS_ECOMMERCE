import { useState, useEffect, useCallback, useMemo } from 'react';
import { AdminOrderDetail } from '@/types/admin-order';
import { OrderStatus } from '@/types/order';
import { adminOrderController } from '@/controllers/admin-order-controller';
import { warehouseFulfillmentController } from '@/controllers/warehouse-fulfillment-controller';
import { useOrderInvoiceModal } from '@/hooks/useOrderInvoiceModal';
import { calculateRealTimeProgress } from '@/utils/logistics-sync';
import { calculateOrderDistanceKm } from '@/utils/geo-distance';
import { getAdminOrderStatusMeta, getAdminPaymentStatusMeta } from '@/constants/admin-order-status';


interface UseAdminOrderDetailModalParams {
  order: AdminOrderDetail | null;
  onStatusUpdated?: () => void;
}

export function useAdminOrderDetailModal({
  order,
  onStatusUpdated,
}: UseAdminOrderDetailModalParams) {
  const invoiceModal = useOrderInvoiceModal();
  // Đồng bộ cờ đã phát hành E-Invoice từ dữ liệu Backend để giữ trạng thái sau khi F5
  const [einvoiceSent, setEinvoiceSent] = useState<boolean>(Boolean(order?.einvoiceSent));
  const [sendingEinvoice, setSendingEinvoice] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState<boolean>(false);
  const [refunding, setRefunding] = useState<boolean>(false);
  const [isInspectModalOpen, setIsInspectModalOpen] = useState<boolean>(false);
  const [inspectDecision, setInspectDecision] = useState<'RESTOCKED' | 'DAMAGED'>('RESTOCKED');
  const [inspectNote, setInspectNote] = useState<string>('');
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [inspecting, setInspecting] = useState<boolean>(false);
  const [localOrder, setLocalOrder] = useState<AdminOrderDetail | null>(order);
  const [simProgress, setSimProgress] = useState<number>(0);
  const [isScannerActive, setIsScannerActive] = useState<boolean>(false);

  // Synchronize localOrder và trạng thái E-Invoice when prop order changes
  useEffect(() => {
    setLocalOrder(order);
    setEinvoiceSent(Boolean(order?.einvoiceSent));
  }, [order]);

  const currentOrder = localOrder || order;

  // Calculate real-time progress based on backend updatedAt timestamp and auto-tick every 2 seconds
  useEffect(() => {
    if (!currentOrder) {
      setSimProgress(0);
      return;
    }

    const updateProgress = () => {
      const distKm = calculateOrderDistanceKm(
        currentOrder.gpsLatitude || currentOrder.shippingAddress?.latitude,
        currentOrder.gpsLongitude || currentOrder.shippingAddress?.longitude
      );
      const prog = calculateRealTimeProgress(
        currentOrder.status,
        currentOrder.updatedAt,
        distKm
      );
      setSimProgress(prog);
    };

    updateProgress();

    // Auto tick real-time progress every 2 seconds for live smooth vehicle animation
    const interval = setInterval(updateProgress, 2000);
    return () => clearInterval(interval);
  }, [currentOrder?.status, currentOrder?.updatedAt]);

  const handleSendEinvoice = useCallback(async () => {
    // Chặn gửi trùng khi đang xử lý hoặc đơn đã phát hành E-Invoice trước đó
    if (!currentOrder?.id || einvoiceSent || sendingEinvoice) return;
    try {
      setSendingEinvoice(true);
      await adminOrderController.sendEInvoice(currentOrder.id);
      setEinvoiceSent(true);
      setLocalOrder((prev) =>
        prev
          ? { ...prev, einvoiceSent: true, einvoiceSentAt: new Date().toISOString() }
          : prev
      );
      setToastMessage(
        `Đã phát hành và gửi Hóa đơn điện tử E-Invoice thành công tới ${
          currentOrder?.customerEmail || 'email khách hàng'
        }.`
      );
      setTimeout(() => {
        setToastMessage(null);
      }, 5000);
    } catch (err: any) {
      setToastMessage(err?.message || 'Không thể gửi Hóa đơn điện tử E-Invoice');
      setTimeout(() => setToastMessage(null), 4000);
    } finally {
      setSendingEinvoice(false);
    }
  }, [currentOrder, einvoiceSent, sendingEinvoice]);

  const handleUpdateStatus = useCallback(
    async (newStatus: OrderStatus, note?: string) => {
      if (!currentOrder?.id) return;
      try {
        setUpdatingStatus(true);
        let res;
        if (newStatus === 'confirmed') {
          res = await adminOrderController.confirmOrder(currentOrder.id);
        } else {
          res = await adminOrderController.updateOrderStatus(currentOrder.id, {
            status: newStatus,
            note: note || `Cập nhật trạng thái sang ${newStatus.toUpperCase()}`,
          });
        }

        if (res && res.data) {
          setLocalOrder(res.data);
          const successMsg = `Đã cập nhật trạng thái đơn sang "${newStatus.toUpperCase()}"`;
          setToastMessage(successMsg);
          // Handled by apiClient toast to avoid double toast
          setTimeout(() => setToastMessage(null), 3000);
          onStatusUpdated?.();
        }
      } catch (err: any) {
        console.error('Lỗi cập nhật trạng thái đơn:', err);
        const errMsg = err?.response?.data?.message || err?.message || 'Không thể cập nhật trạng thái đơn hàng!';
        // Handled by apiClient toast to avoid double toast
        setToastMessage(errMsg);
        setTimeout(() => setToastMessage(null), 4000);
      } finally {
        setUpdatingStatus(false);
      }
    },
    [currentOrder, onStatusUpdated]
  );

  /**
   * Xác nhận đã hoàn tiền thủ công (đối soát cho đơn đã hủy/trả hàng có paymentStatus = completed)
   */
  const handleMarkRefunded = useCallback(async () => {
    if (!currentOrder?.id || refunding) return;
    try {
      setRefunding(true);
      const res = await adminOrderController.markOrderRefunded(currentOrder.id);
      if (res && res.data) {
        setLocalOrder(res.data);
        setToastMessage('Đã xác nhận hoàn tiền (REFUNDED) thành công!');
        setTimeout(() => setToastMessage(null), 3000);
        onStatusUpdated?.();
      }
    } catch (err: any) {
      const errMsg = err?.response?.data?.message || err?.message || 'Không thể xác nhận hoàn tiền!';
      setToastMessage(errMsg);
      setTimeout(() => setToastMessage(null), 4000);
    } finally {
      setRefunding(false);
    }
  }, [currentOrder?.id, refunding, onStatusUpdated]);

  const openInspectReturnModal = useCallback(() => {
    setInspectDecision('RESTOCKED');
    setInspectNote('');
    setInspectError(null);
    setIsInspectModalOpen(true);
  }, []);

  const closeInspectReturnModal = useCallback(() => {
    if (inspecting) return;
    setIsInspectModalOpen(false);
    setInspectError(null);
  }, [inspecting]);

  const handleInspectDecisionChange = useCallback((next: 'RESTOCKED' | 'DAMAGED') => {
    setInspectDecision(next);
    setInspectError(null);
  }, []);

  const handleInspectNoteChange = useCallback((val: string) => {
    setInspectNote(val);
    if (val.trim()) setInspectError(null);
  }, []);

  /**
   * Kiểm hàng hoàn trả & xử lý Nhập lại kho (RESTOCKED) hoặc Đánh dấu hàng lỗi (DAMAGED)
   */
  const handleSubmitReturnInspection = useCallback(async () => {
    if (!currentOrder?.id || inspecting) return;
    const trimmed = inspectNote.trim();
    if (inspectDecision === 'DAMAGED' && !trimmed) {
      setInspectError('Vui lòng nhập lý do/tình trạng lỗi khi đánh dấu hàng hỏng!');
      return;
    }

    try {
      setInspecting(true);
      setInspectError(null);
      const res = await warehouseFulfillmentController.inspectReturnedOrder(
        currentOrder.id,
        inspectDecision,
        trimmed || undefined
      );
      if (res && res.data) {
        setLocalOrder(res.data);
        setIsInspectModalOpen(false);
        setToastMessage(
          inspectDecision === 'RESTOCKED'
            ? 'Đã kiểm hàng & nhập lại tồn kho thành công!'
            : 'Đã đánh dấu hàng lỗi / hư hỏng (không nhập lại kho)!'
        );
        setTimeout(() => setToastMessage(null), 3500);
        onStatusUpdated?.();
      }
    } catch (err: any) {
      const errMsg =
        err?.response?.data?.message || err?.message || 'Không thể xử lý kiểm hàng hoàn!';
      setInspectError(errMsg);
    } finally {
      setInspecting(false);
    }
  }, [currentOrder?.id, inspecting, inspectDecision, inspectNote, onStatusUpdated]);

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
      second: '2-digit',
    });
  }, []);

  const orderStatusMeta = useMemo(
    () => getAdminOrderStatusMeta(currentOrder?.status),
    [currentOrder?.status]
  );

  const paymentStatusMeta = useMemo(
    () => getAdminPaymentStatusMeta(currentOrder?.paymentStatus),
    [currentOrder?.paymentStatus]
  );

  const statusHistoriesWithMeta = useMemo(
    () =>
      (currentOrder?.statusHistories || []).map((h) => ({
        ...h,
        statusMeta: getAdminOrderStatusMeta(h.status),
      })),
    [currentOrder?.statusHistories]
  );

  return {
    currentOrder,
    setLocalOrder,
    einvoiceSent,
    sendingEinvoice,
    toastMessage,
    setToastMessage,
    updatingStatus,
    refunding,
    isInspectModalOpen,
    inspectDecision,
    inspectNote,
    inspectError,
    inspecting,
    simProgress,
    setSimProgress,
    isScannerActive,
    setIsScannerActive,
    orderStatusMeta,
    paymentStatusMeta,
    statusHistoriesWithMeta,
    handleSendEinvoice,
    handleUpdateStatus,
    handleMarkRefunded,
    openInspectReturnModal,
    closeInspectReturnModal,
    handleInspectDecisionChange,
    handleInspectNoteChange,
    handleSubmitReturnInspection,
    invoiceModal,
    formatCurrency,
    formatDate,
  };
}
