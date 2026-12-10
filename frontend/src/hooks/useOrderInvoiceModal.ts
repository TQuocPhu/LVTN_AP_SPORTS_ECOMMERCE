'use client';

import { useState, useCallback, useMemo, SyntheticEvent } from 'react';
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
  const [format, setFormatState] = useState<InvoicePaperFormat>('A4');
  const [printableOrder, setPrintableOrder] = useState<PrintableOrderData | null>(null);
  const [previewHeightPx, setPreviewHeightPx] = useState<number>(840);

  const setFormat = useCallback((nextFormat: InvoicePaperFormat) => {
    setFormatState(nextFormat);
    setPreviewHeightPx(nextFormat === 'B300' ? 560 : 840);
  }, []);

  // Mở Modal xem trước hóa đơn cho một đơn hàng (hỗ trợ cả Customer và Admin Order)
  const openInvoiceModal = useCallback(
    (order: OrderResponse | AdminOrderDetail | null | undefined, initialFormat: InvoicePaperFormat = 'A4') => {
      const normalized = normalizeOrderForPrint(order);
      if (!normalized) return;
      setPrintableOrder(normalized);
      setFormatState(initialFormat);
      setPreviewHeightPx(initialFormat === 'B300' ? 560 : 840);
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

  // Tự động đo chiều cao thực của tài liệu hóa đơn bên trong iframe để bỏ thanh cuộn lồng nhau
  const handlePreviewIframeLoad = useCallback((e: SyntheticEvent<HTMLIFrameElement>) => {
    try {
      const doc = e.currentTarget.contentDocument;
      if (!doc) return;
      const measured = Math.max(
        doc.body?.scrollHeight || 0,
        doc.documentElement?.scrollHeight || 0
      );
      if (measured > 200) {
        setPreviewHeightPx(measured + 12);
      }
    } catch {
      // Giữ chiều cao mặc định nếu trình duyệt chặn đọc contentDocument
    }
  }, []);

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
    previewHeightPx,
    handlePreviewIframeLoad,
    openInvoiceModal,
    closeInvoiceModal,
    handlePrint,
  };
}
