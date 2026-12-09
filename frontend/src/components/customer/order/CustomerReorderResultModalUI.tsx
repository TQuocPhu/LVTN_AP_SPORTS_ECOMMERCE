'use client';

import React from 'react';
import {
  X,
  ShoppingCart,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ArrowRight,
  PackageCheck,
} from 'lucide-react';

interface CustomerReorderResultModalUIProps {
  isOpen: boolean;
  orderCode: string;
  summaryMessage?: string;
  addedItems: string[];
  adjustedItems: string[];
  skippedItems: string[];
  hasUsableCartItem: boolean;
  statusVariant: 'error' | 'warning' | 'success';
  errorMessage: string | null;
  onClose: () => void;
  onGoToCart: () => void;
}

/**
 * Modal hiển thị kết quả chi tiết sau khi bấm "Mua Lại" một đơn hàng trên Web Khách hàng.
 * Tuân thủ nghiêm ngặt kiến trúc Layer Architecture:
 * - Pure UI Component (không chứa logic xử lý hay useState/useEffect).
 * - Hỗ trợ đầy đủ giao diện Dark/Light mode của trang khách hàng.
 */
export function CustomerReorderResultModalUI({
  isOpen,
  orderCode,
  summaryMessage,
  addedItems,
  adjustedItems,
  skippedItems,
  hasUsableCartItem,
  statusVariant,
  errorMessage,
  onClose,
  onGoToCart,
}: CustomerReorderResultModalUIProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden transition-colors">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                statusVariant === 'error'
                  ? 'bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400'
                  : statusVariant === 'warning'
                  ? 'bg-amber-100 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400'
                  : 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400'
              }`}
            >
              <PackageCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-black text-base uppercase tracking-tight truncate">
                Kết Quả Mua Lại Đơn Hàng
              </h3>
              <p className="text-xs font-mono font-bold text-slate-500 dark:text-slate-400">
                Mã đơn: #{orderCode}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Đóng hộp thoại"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4 max-h-[65vh] overflow-y-auto">
          {errorMessage ? (
            <div className="rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/30 p-4 flex items-start gap-3">
              <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-rose-800 dark:text-rose-300">
                  Không thể thực hiện mua lại đơn hàng
                </p>
                <p className="text-xs text-rose-700 dark:text-rose-400 leading-relaxed">
                  {errorMessage}
                </p>
              </div>
            </div>
          ) : (
            <>
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200 leading-relaxed">
                {summaryMessage}
              </p>

              {/* 1. Nhóm sản phẩm đã thêm thành công đủ số lượng */}
              {addedItems.length > 0 && (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/25 p-3.5 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Đã thêm vào giỏ hàng ({addedItems.length})</span>
                  </div>
                  <ul className="space-y-1.5 pl-6 list-disc text-xs font-medium text-emerald-900 dark:text-emerald-200">
                    {addedItems.map((item, idx) => (
                      <li key={`added-${idx}`}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* 2. Nhóm sản phẩm được điều chỉnh số lượng theo tồn kho thực tế */}
              {adjustedItems.length > 0 && (
                <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/80 dark:bg-amber-950/25 p-3.5 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-700 dark:text-amber-400">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Điều chỉnh số lượng theo tồn kho ({adjustedItems.length})</span>
                  </div>
                  <ul className="space-y-1.5 pl-6 list-disc text-xs font-medium text-amber-900 dark:text-amber-200">
                    {adjustedItems.map((item, idx) => (
                      <li key={`adjusted-${idx}`}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* 3. Nhóm sản phẩm không thể mua lại (Hết hàng / Ngừng kinh doanh) */}
              {skippedItems.length > 0 && (
                <div className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50/80 dark:bg-rose-950/25 p-3.5 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-rose-700 dark:text-rose-400">
                    <XCircle className="w-4 h-4 shrink-0" />
                    <span>Không thể thêm / Bỏ qua ({skippedItems.length})</span>
                  </div>
                  <ul className="space-y-1.5 pl-6 list-disc text-xs font-medium text-rose-900 dark:text-rose-200">
                    {skippedItems.map((item, idx) => (
                      <li key={`skipped-${idx}`}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/60 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition-colors cursor-pointer"
          >
            Đóng
          </button>

          {hasUsableCartItem && !errorMessage && (
            <button
              type="button"
              onClick={onGoToCart}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-xs shadow-md shadow-orange-500/20 transition-all cursor-pointer"
            >
              <ShoppingCart className="w-4 h-4" />
              <span>Đi Đến Giỏ Hàng</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
