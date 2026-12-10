'use client';

import React from 'react';
import { AlertCircle, CircleCheck, Clock, RotateCcw, X } from 'lucide-react';
import { OrderResponse } from '@/types/order';

interface CustomerOrderActionModalUIProps {
  actionType: 'cancel' | 'return' | 'complete' | null;
  order: OrderResponse | null;
  reason: string;
  reasonError?: string | null;
  returnReasonPresets?: string[];
  returnEligibilityNote?: string | null;
  isSubmitting?: boolean;
  onChangeReason: (reason: string) => void;
  onSelectPreset?: (preset: string) => void;
  onConfirm: () => void;
  onClose: () => void;
}

/**
 * Pure UI Modal xác nhận Hủy đơn, Xác nhận Đã Nhận Hàng và Yêu cầu Trả Hàng 7 ngày.
 * Hỗ trợ Dark/Light mode đồng bộ trang Khách hàng, không chứa useState/useEffect hay logic nghiệp vụ.
 */
export function CustomerOrderActionModalUI({
  actionType,
  order,
  reason,
  reasonError,
  returnReasonPresets = [],
  returnEligibilityNote,
  isSubmitting = false,
  onChangeReason,
  onSelectPreset,
  onConfirm,
  onClose,
}: CustomerOrderActionModalUIProps) {
  if (!actionType || !order) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4 my-auto transition-colors">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="font-black text-base uppercase flex items-center gap-2">
            {actionType === 'complete' ? (
              <CircleCheck className="w-5 h-5 text-emerald-500" />
            ) : actionType === 'return' ? (
              <RotateCcw className="w-5 h-5 text-amber-500" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-500" />
            )}
            <span>
              {actionType === 'cancel'
                ? 'Xác Nhận Hủy Đơn Hàng'
                : actionType === 'complete'
                ? 'Xác Nhận Đã Nhận Hàng'
                : 'Yêu Cầu Trả Hàng / Hoàn Tiền'}
            </span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          {actionType === 'complete' ? (
            <>
              Bạn xác nhận đã nhận được kiện hàng cho đơn{' '}
              <strong>#{order.orderCode}</strong> và kiểm tra hài lòng với sản phẩm?
              Sau khi xác nhận, bạn vẫn được hỗ trợ đổi trả trong vòng <strong>7 ngày</strong> kể từ ngày giao.
            </>
          ) : actionType === 'return' ? (
            <>
              Gửi yêu cầu trả hàng / hoàn tiền cho đơn <strong>#{order.orderCode}</strong>.
              Bộ phận kho sẽ kiểm tra tình trạng sản phẩm khi nhận lại trước khi hoàn tiền.
            </>
          ) : (
            <>
              Bạn có chắc chắn muốn <strong>hủy đơn hàng này</strong> cho đơn{' '}
              <strong>#{order.orderCode}</strong> không?
            </>
          )}
        </p>

        {actionType === 'return' && returnEligibilityNote && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>{returnEligibilityNote}</span>
          </div>
        )}

        {actionType === 'return' && returnReasonPresets.length > 0 && onSelectPreset && (
          <div className="space-y-1.5">
            <span className="block text-[11px] font-bold text-slate-500 dark:text-slate-400">
              Chọn nhanh lý do phổ biến:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {returnReasonPresets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onSelectPreset(preset)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                    reason === preset
                      ? 'bg-amber-500 text-white border-amber-500'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-amber-400'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
        )}

        {actionType !== 'complete' && (
          <div>
            <label className="block text-xs font-bold mb-1 text-slate-700 dark:text-slate-300">
              {actionType === 'return' ? (
                <>
                  Lý do trả hàng <span className="text-rose-500">*</span> (tối thiểu 5 ký tự):
                </>
              ) : (
                'Lý do (Tùy chọn):'
              )}
            </label>
            <textarea
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(e) => onChangeReason(e.target.value)}
              placeholder={
                actionType === 'return'
                  ? 'Mô tả chi tiết tình trạng sản phẩm hoặc lý do đổi trả...'
                  : 'Nhập lý do thực hiện thao tác...'
              }
              className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
            />
            {reasonError && (
              <p className="mt-1 text-[11px] font-semibold text-rose-500">{reasonError}</p>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs transition-all cursor-pointer disabled:opacity-50"
          >
            Bỏ Qua
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onConfirm}
            className={`px-5 py-2 rounded-xl font-bold text-xs text-white shadow-md transition-all cursor-pointer disabled:opacity-50 ${
              actionType === 'cancel'
                ? 'bg-rose-600 hover:bg-rose-700'
                : actionType === 'complete'
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : 'bg-amber-600 hover:bg-amber-700'
            }`}
          >
            {isSubmitting
              ? 'Đang Xử Lý...'
              : actionType === 'complete'
              ? 'Xác Nhận Đã Nhận Hàng'
              : actionType === 'return'
              ? 'Gửi Yêu Cầu Trả Hàng'
              : 'Xác Nhận Hủy Đơn'}
          </button>
        </div>
      </div>
    </div>
  );
}
