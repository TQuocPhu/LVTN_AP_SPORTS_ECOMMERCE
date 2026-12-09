'use client';

import { useState, useCallback, useMemo } from 'react';
import { OrderResponse } from '@/types/order';
import { AdminOrderDetail } from '@/types/admin-order';
import {
  InvoicePaperFormat,
  PrintableOrderData,
  normalizeOrderForPrint,
  buildInvoiceHtml,
  printInvoiceHtml,
} from '@/utils/invoice-template';

/**
 * Custom Hook quản lý Modal Xem Trước & In Hóa Đơn 2 khổ (B300 và A4).
 * Tách biệt hoàn toàn state & logic sinh mẫu in ra khỏi Component UI.
 */
export function useOrderInvoiceModal() {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [format, setFormat] = useState<InvoicePaperFormat>('A4');
  const [printableOrder, setPrintableOrder] = useState<PrintableOrderData | null>(null);

  // Mở Modal xem trước hóa đơn cho một đơn hàng (hỗ trợ cả Customer và Admin Order)
  const openInvoiceModal = useCallback(
    (order: OrderResponse | AdminOrderDetail | null | undefined, initialFormat: InvoicePaperFormat = 'A4') => {
      const normalized = normalizeOrderForPrint(order);
      if (!normalized) return;
      setPrintableOrder(normalized);
      setFormat(initialFormat);
      setIsOpen(true);
    },
    []
  );

  // Đóng Modal xem trước hóa đơn
  const closeInvoiceModal = useCallback(() => {
    setIsOpen(false);
  }, []);

  // Tạo tài liệu HTML tương ứng với khổ giấy đang chọn
  const previewHtml = useMemo(() => {
    if (!printableOrder) return '';
    return buildInvoiceHtml(printableOrder, format);
  }, [printableOrder, format]);

  // Gọi hộp thoại in / xuất PDF của trình duyệt
  const handlePrint = useCallback(() => {
    if (!previewHtml) return;
    printInvoiceHtml(previewHtml);
  }, [previewHtml]);

  return {
    isOpen,
    format,
    setFormat,
    printableOrder,
    previewHtml,
    openInvoiceModal,
    closeInvoiceModal,
    handlePrint,
  };
}
