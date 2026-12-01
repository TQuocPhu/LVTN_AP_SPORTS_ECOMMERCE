'use client';

import React from 'react';
import {
  RotateCcw,
  PackageCheck,
  AlertTriangle,
  Clock,
  User,
  CheckCircle2,
  X,
  RefreshCw,
} from 'lucide-react';
import { AdminOrderDetail } from '@/types/admin-order';

interface PendingReturnRestockTableProps {
  orders: AdminOrderDetail[];
  loading: boolean;
  inspectingOrder: AdminOrderDetail | null;
  decision: 'RESTOCKED' | 'DAMAGED';
  note: string;
  formError: string | null;
  submitting: boolean;
  onRefresh: () => void;
  onOpenInspectModal: (order: AdminOrderDetail) => void;
  onCloseInspectModal: () => void;
  onDecisionChange: (decision: 'RESTOCKED' | 'DAMAGED') => void;
  onNoteChange: (note: string) => void;
  onSubmitInspection: () => void;
  formatCurrency: (val?: number) => string;
  formatDate: (dateStr?: string) => string;
}

/**
 * Bảng danh sách đơn trả hàng (returned) chờ Thủ kho / Admin kiểm tra chất lượng
 * để quyết định Nhập lại tồn kho (RESTOCKED) hoặc Đánh dấu hàng lỗi (DAMAGED).
 * Thuần UI (không sử dụng useState / useEffect).
 */
export function PendingReturnRestockTable({
  orders,
  loading,
  inspectingOrder,
  decision,
  note,
  formError,
  submitting,
  onRefresh,
  onOpenInspectModal,
  onCloseInspectModal,
  onDecisionChange,
  onNoteChange,
  onSubmitInspection,
  formatCurrency,
  formatDate,
}: PendingReturnRestockTableProps) {
  if (loading) {
    return (
      <div className="py-20 text-center space-y-3 bg-white rounded-3xl border border-slate-200">
        <div className="w-10 h-10 border-4 border-rose-500 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="font-bold text-slate-500 text-xs">
          Đang tải danh sách đơn trả hàng chờ kiểm kho...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-rose-600" />
              <span>Đơn Hàng Trả Về Chờ Kiểm Tra &amp; Xử Lý Tồn Kho ({orders.length})</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Kiểm tra hàng hoàn trả từ khách: chọn <strong>Nhập lại kho</strong> (tự động cộng tồn kho, hoàn mã giảm giá &amp; lập phiếu PNK-TH) hoặc <strong>Đánh dấu hàng lỗi</strong> (không cộng lại kho).
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Làm Mới</span>
          </button>
        </div>

        {orders.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <h4 className="text-base font-black text-slate-800">
              Không có đơn trả hàng nào đang chờ kiểm tra
            </h4>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Tất cả đơn hàng bị khách trả lại đã được bộ phận kho kiểm định và xử lý xong.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-black uppercase text-slate-500">
                  <th className="py-3.5 px-5">Mã Đơn &amp; Thời Gian</th>
                  <th className="py-3.5 px-4">Khách Hàng &amp; Lý Do Trả</th>
                  <th className="py-3.5 px-4">Sản Phẩm Hoàn Trả</th>
                  <th className="py-3.5 px-4 text-right">Giá Trị Đơn</th>
                  <th className="py-3.5 px-5 text-center">Kiểm Hàng &amp; Nhập Kho</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((order) => {
                  const returnReasonHistory = (order.statusHistories || []).find(
                    (h) => h.status?.toLowerCase() === 'returned'
                  );
                  return (
                    <tr key={order.id} className="hover:bg-rose-50/30 transition-colors">
                      <td className="py-4 px-5 align-top">
                        <span className="font-mono font-black text-slate-900 block">
                          #{order.orderCode}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 mt-1">
                          <Clock className="w-3 h-3" />
                          {formatDate(order.updatedAt)}
                        </span>
                        {order.couponCode && (
                          <span className="block mt-1.5 px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold w-fit">
                            Mã KM: {order.couponCode}
                          </span>
                        )}
                      </td>

                      <td className="py-4 px-4 align-top max-w-xs">
                        <p className="font-bold text-slate-900 flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-slate-400" />
                          <span>{order.customerName || 'Khách hàng'}</span>
                        </p>
                        <p className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5 mt-1.5">
                          {returnReasonHistory?.note || 'Khách hàng gửi yêu cầu trả hàng / hoàn tiền'}
                        </p>
                      </td>

                      <td className="py-4 px-4 align-top">
                        <div className="space-y-1">
                          {(order.items || []).map((item, idx) => (
                            <div key={item.id || idx} className="text-[11px] text-slate-700">
                              <span className="font-bold">{item.productName}</span>
                              <span className="text-slate-500">
                                {' '}
                                (SL: <strong className="text-slate-900">x{item.quantity}</strong>
                                {item.size ? ` • ${item.size}` : ''}
                                {item.color ? ` • ${item.color}` : ''})
                              </span>
                            </div>
                          ))}
                        </div>
                      </td>

                      <td className="py-4 px-4 align-top text-right">
                        <span className="font-black text-slate-900 block">
                          {formatCurrency(order.finalAmount)}
                        </span>
                        <span className="text-[10px] font-semibold text-slate-500">
                          {order.paymentMethod} ({order.paymentStatus})
                        </span>
                      </td>

                      <td className="py-4 px-5 align-top text-center">
                        <button
                          type="button"
                          onClick={() => onOpenInspectModal(order)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs shadow-sm transition-all cursor-pointer"
                        >
                          <PackageCheck className="w-4 h-4" />
                          <span>Kiểm Hàng Trả Về</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal xác nhận kết quả kiểm tra hàng hoàn */}
      {inspectingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden text-slate-900">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50">
              <div className="flex items-center gap-2.5">
                <RotateCcw className="w-5 h-5 text-rose-600" />
                <div>
                  <h3 className="text-sm font-black uppercase">
                    Kiểm Tra Hàng Hoàn Đơn #{inspectingOrder.orderCode}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Xác nhận tình trạng hàng khách trả để xử lý tồn kho chính xác
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseInspectModal}
                disabled={submitting}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="space-y-2">
                <label className="block font-black uppercase text-[11px] text-slate-600">
                  Chọn kết quả kiểm định hàng trả về:
                </label>

                <button
                  type="button"
                  onClick={() => onDecisionChange('RESTOCKED')}
                  className={`w-full text-left p-3.5 rounded-xl border transition-all flex items-start gap-3 cursor-pointer ${
                    decision === 'RESTOCKED'
                      ? 'border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-500/20'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <PackageCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-black text-slate-900">
                      Hàng đạt chuẩn — Nhập lại tồn kho (RESTOCKED)
                    </p>
                    <p className="text-[11px] text-slate-600">
                      Tự động cộng lại tồn kho Sản phẩm &amp; Biến thể, hoàn lại 1 lượt mã giảm giá (nếu có) và lập phiếu nhập kho <code>PNK-TH-{inspectingOrder.orderCode}</code>.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onDecisionChange('DAMAGED')}
                  className={`w-full text-left p-3.5 rounded-xl border transition-all flex items-start gap-3 cursor-pointer ${
                    decision === 'DAMAGED'
                      ? 'border-rose-600 bg-rose-50/70 ring-2 ring-rose-500/20'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-black text-slate-900">
                      Hàng lỗi / Hư hỏng — Không nhập lại kho (DAMAGED)
                    </p>
                    <p className="text-[11px] text-slate-600">
                      Không cộng lại tồn kho để tránh bán hàng hỏng cho khách tiếp theo. Chỉ đóng hồ sơ chờ và ghi nhận lý do lỗi vào lịch sử đơn hàng.
                    </p>
                  </div>
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="block font-bold text-slate-700">
                  Ghi chú tình trạng kiểm hàng{' '}
                  {decision === 'DAMAGED' ? (
                    <span className="text-rose-600">(Bắt buộc *)</span>
                  ) : (
                    <span className="text-slate-400 font-normal">(Tùy chọn)</span>
                  )}
                </label>
                <textarea
                  rows={3}
                  value={note}
                  onChange={(e) => onNoteChange(e.target.value)}
                  placeholder={
                    decision === 'RESTOCKED'
                      ? 'VD: Hàng còn nguyên tem mác, bao bì đẹp, đã nhập lại kệ...'
                      : 'VD: Giày bị rách đế / rách hộp không thể tái bán...'
                  }
                  className="w-full p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                />
                {formError && (
                  <p className="text-[11px] font-bold text-rose-600 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{formError}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onCloseInspectModal}
                disabled={submitting}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={onSubmitInspection}
                disabled={submitting}
                className={`px-4 py-2 rounded-xl font-extrabold text-xs text-white shadow-sm transition-all cursor-pointer disabled:opacity-50 ${
                  decision === 'RESTOCKED'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {submitting
                  ? 'Đang Xử Lý...'
                  : decision === 'RESTOCKED'
                  ? 'Xác Nhận Nhập Lại Kho'
                  : 'Xác Nhận Đánh Dấu Hàng Lỗi'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
