'use client';

import React from 'react';
import { Printer, X, FileText, Receipt } from 'lucide-react';
import { InvoicePaperFormat } from '@/utils/invoice-template';

interface OrderInvoicePreviewModalUIProps {
  isOpen: boolean;
  orderCode?: string;
  format: InvoicePaperFormat;
  previewHtml: string;
  previewHeightPx?: number;
  /** Phân biệt giao diện Khách hàng (Dark/Light) và Quản trị Admin (chỉ Light-only) */
  variant?: 'customer' | 'admin';
  onChangeFormat: (fmt: InvoicePaperFormat) => void;
  onPreviewLoad?: React.ReactEventHandler<HTMLIFrameElement>;
  onPrint: () => void;
  onClose: () => void;
}

/**
 * Pure UI Modal xem trước & in hóa đơn 2 khổ (B300 cuộn nhiệt 80mm và A4 chuẩn văn phòng).
 * Tuân thủ Layer Architecture: Không chứa useState/useEffect.
 */
export function OrderInvoicePreviewModalUI({
  isOpen,
  orderCode,
  format,
  previewHtml,
  previewHeightPx,
  variant = 'customer',
  onChangeFormat,
  onPreviewLoad,
  onPrint,
  onClose,
}: OrderInvoicePreviewModalUIProps) {
  if (!isOpen) return null;

  const isCustomer = variant === 'customer';

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs">
      <div
        className={`w-full max-w-4xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[92vh] transition-colors ${
          isCustomer
            ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Header Modal */}
        <div
          className={`flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b ${
            isCustomer
              ? 'border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90'
              : 'border-slate-100 bg-slate-50'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
                isCustomer
                  ? 'bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 border-orange-200 dark:border-orange-800'
                  : 'bg-orange-50 text-orange-600 border-orange-200'
              }`}
            >
              <Printer className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-black text-base uppercase tracking-tight">
                Xem Trước &amp; In Hóa Đơn
              </h3>
              <p
                className={`text-xs font-mono font-bold ${
                  isCustomer ? 'text-slate-500 dark:text-slate-400' : 'text-slate-500'
                }`}
              >
                Đơn hàng #{orderCode || '---'}
              </p>
            </div>
          </div>

          {/* Bộ chuyển đổi 2 khổ in B300 & A4 */}
          <div className="flex items-center gap-2">
            <div
              className={`inline-flex rounded-xl p-1 border ${
                isCustomer
                  ? 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                  : 'bg-slate-100 border-slate-200'
              }`}
            >
              <button
                type="button"
                onClick={() => onChangeFormat('A4')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                  format === 'A4'
                    ? 'bg-orange-600 text-white shadow-xs'
                    : isCustomer
                    ? 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Khổ A4</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeFormat('B300')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                  format === 'B300'
                    ? 'bg-orange-600 text-white shadow-xs'
                    : isCustomer
                    ? 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Receipt className="w-3.5 h-3.5" />
                <span>Khổ B300 (80mm)</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className={`p-2 rounded-lg transition-colors cursor-pointer ${
                isCustomer
                  ? 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
                  : 'text-slate-400 hover:text-slate-700'
              }`}
              aria-label="Đóng xem trước hóa đơn"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Khung xem trước giấy in (nền bàn sáng/tối tách biệt với tờ giấy trắng nguyên vẹn, 1 thanh cuộn ngoài duy nhất) */}
        <div
          className={`flex-1 overflow-y-auto p-5 sm:p-8 flex justify-center items-start ${
            isCustomer ? 'bg-slate-200/80 dark:bg-slate-950/90' : 'bg-slate-200/75'
          }`}
        >
          <div
            className={`shrink-0 bg-white shadow-2xl border border-slate-300/90 rounded-sm overflow-hidden transition-all ${
              format === 'B300' ? 'w-[324px]' : 'w-full max-w-[794px]'
            }`}
          >
            <iframe
              key={format}
              title={`Hóa đơn ${format}`}
              srcDoc={previewHtml}
              sandbox="allow-same-origin"
              scrolling="no"
              onLoad={onPreviewLoad}
              style={{
                height: `${previewHeightPx || (format === 'B300' ? 560 : 840)}px`,
              }}
              className="w-full block bg-white border-0"
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div
          className={`px-6 py-4 border-t flex flex-wrap items-center justify-between gap-3 ${
            isCustomer
              ? 'border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80'
              : 'border-slate-100 bg-slate-50'
          }`}
        >
          <p
            className={`text-xs ${
              isCustomer ? 'text-slate-500 dark:text-slate-400' : 'text-slate-500'
            }`}
          >
            {format === 'B300'
              ? 'Khổ B300 (cuộn nhiệt 80mm / 300px) phù hợp máy in bill tại quầy & dán kiện hàng.'
              : 'Khổ A4 chuẩn văn phòng (210mm × 297mm) phù hợp lưu chứng từ hoặc xuất file PDF.'}
          </p>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className={`px-4 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                isCustomer
                  ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              Đóng
            </button>
            <button
              type="button"
              onClick={onPrint}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-xs shadow-md shadow-orange-500/20 transition-all cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>In / Xuất PDF ({format})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
