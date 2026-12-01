'use client';

import { useState, useEffect, useCallback } from 'react';
import { AdminOrderDetail } from '@/types/admin-order';
import { warehouseFulfillmentController } from '@/controllers/warehouse-fulfillment-controller';
import { toast } from 'sonner';

/**
 * Hook quản lý danh sách đơn hàng đã trả (returned) đang chờ bộ phận kho kiểm hàng hoàn
 * để quyết định Nhập lại tồn kho (RESTOCKED) hoặc Đánh dấu hàng lỗi (DAMAGED).
 */
export function usePendingReturnRestockOrders(onInspectionSuccess?: () => void) {
  const [orders, setOrders] = useState<AdminOrderDetail[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [inspectingOrder, setInspectingOrder] = useState<AdminOrderDetail | null>(null);
  const [decision, setDecision] = useState<'RESTOCKED' | 'DAMAGED'>('RESTOCKED');
  const [note, setNote] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const fetchOrders = useCallback(async () => {
    try {
      setLoading(true);
      const res = await warehouseFulfillmentController.getPendingReturnRestockOrders();
      if (res && res.data) {
        setOrders(res.data);
      } else {
        setOrders([]);
      }
    } catch (err) {
      console.error('Lỗi khi tải danh sách đơn trả hàng chờ kiểm kho:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  // Đồng bộ tự động khi có đơn hàng vừa chuyển trạng thái returned từ WebSocket
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOrdersUpdated = () => {
      fetchOrders();
    };
    window.addEventListener('orders_updated', handleOrdersUpdated);
    return () => window.removeEventListener('orders_updated', handleOrdersUpdated);
  }, [fetchOrders]);

  const openInspectModal = useCallback((order: AdminOrderDetail) => {
    setInspectingOrder(order);
    setDecision('RESTOCKED');
    setNote('');
    setFormError(null);
  }, []);

  const closeInspectModal = useCallback(() => {
    if (submitting) return;
    setInspectingOrder(null);
    setDecision('RESTOCKED');
    setNote('');
    setFormError(null);
  }, [submitting]);

  const handleDecisionChange = useCallback((nextDecision: 'RESTOCKED' | 'DAMAGED') => {
    setDecision(nextDecision);
    setFormError(null);
  }, []);

  const handleNoteChange = useCallback((val: string) => {
    setNote(val);
    if (val.trim()) {
      setFormError(null);
    }
  }, []);

  const submitInspection = useCallback(async () => {
    if (!inspectingOrder || submitting) return;
    const trimmed = note.trim();
    if (decision === 'DAMAGED' && !trimmed) {
      setFormError('Vui lòng nhập lý do/tình trạng lỗi khi đánh dấu hàng hỏng!');
      return;
    }

    try {
      setSubmitting(true);
      setFormError(null);
      const res = await warehouseFulfillmentController.inspectReturnedOrder(
        inspectingOrder.id,
        decision,
        trimmed || undefined
      );
      if (res && res.data) {
        setOrders((prev) => prev.filter((o) => o.id !== inspectingOrder.id));
        toast.success(
          decision === 'RESTOCKED'
            ? `Đã kiểm hàng & nhập lại kho thành công cho đơn #${inspectingOrder.orderCode}!`
            : `Đã đánh dấu hàng lỗi (không nhập kho) cho đơn #${inspectingOrder.orderCode}!`
        );
        setInspectingOrder(null);
        setNote('');
        onInspectionSuccess?.();
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Không thể xử lý kiểm hàng hoàn!';
      setFormError(msg);
    } finally {
      setSubmitting(false);
    }
  }, [inspectingOrder, submitting, decision, note, onInspectionSuccess]);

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

  return {
    orders,
    loading,
    inspectingOrder,
    decision,
    note,
    formError,
    submitting,
    refreshOrders: fetchOrders,
    openInspectModal,
    closeInspectModal,
    handleDecisionChange,
    handleNoteChange,
    submitInspection,
    formatCurrency,
    formatDate,
  };
}
