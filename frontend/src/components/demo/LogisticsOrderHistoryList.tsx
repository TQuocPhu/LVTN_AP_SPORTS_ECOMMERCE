'use client';

import React from 'react';
import {
  History,
  Eye,
  Clock,
  MapPin,
  Truck,
  Phone,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  PackageCheck,
} from 'lucide-react';
import { AdminOrderDetail } from '@/types/admin-order';

export interface HistoryStatusOption {
  value: string;
  label: string;
}

interface LogisticsOrderHistoryListProps {
  orders: AdminOrderDetail[];
  loading: boolean;
  error: string | null;
  statusFilter: string;
  onStatusFilterChange: (status: string) => void;
  statusOptions: HistoryStatusOption[];
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onRefetch: () => void;
  onSelectOrder: (order: AdminOrderDetail) => void;
  formatCurrency: (val?: number) => string;
  formatDate: (dateStr?: string) => string;
  variant?: 'light' | 'dark';
  accent?: 'orange' | 'blue' | 'emerald';
}

// Ánh xạ nhãn tiếng Việt và màu sắc cho từng trạng thái đơn hàng trong lịch sử
function getHistoryStatusBadge(status: string, isDark: boolean) {
  const s = (status || '').toLowerCase();
  switch (s) {
    case 'shipped':
      return {
        label: 'Đã qua Bưu cục (shipped)',
        cls: isDark
          ? 'bg-cyan-950/70 text-cyan-300 border-cyan-800'
          : 'bg-cyan-50 text-cyan-700 border-cyan-200',
      };
    case 'shipping':
      return {
        label: 'Đang giao hàng (shipping)',
        cls: isDark
          ? 'bg-blue-950/70 text-blue-300 border-blue-800'
          : 'bg-blue-50 text-blue-700 border-blue-200',
      };
    case 'delivered':
      return {
        label: 'Đã giao thành công (delivered)',
        cls: isDark
          ? 'bg-emerald-950/70 text-emerald-300 border-emerald-800'
          : 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'completed':
      return {
        label: 'Khách đã xác nhận (completed)',
        cls: isDark
          ? 'bg-teal-950/80 text-teal-300 border-teal-700'
          : 'bg-teal-50 text-teal-700 border-teal-200',
      };
    case 'returned':
      return {
        label: 'Trả hàng / Hoàn hàng (returned)',
        cls: isDark
          ? 'bg-amber-950/80 text-amber-300 border-amber-700'
          : 'bg-amber-50 text-amber-700 border-amber-200',
      };
    default:
      return {
        label: status?.toUpperCase() || 'KHÔNG RÕ',
        cls: isDark
          ? 'bg-slate-800 text-slate-300 border-slate-700'
          : 'bg-slate-100 text-slate-700 border-slate-200',
      };
  }
}

export function LogisticsOrderHistoryList({
  orders,
  loading,
  error,
  statusFilter,
  onStatusFilterChange,
  statusOptions,
  page,
  totalPages,
  onPageChange,
  onRefetch,
  onSelectOrder,
  formatCurrency,
  formatDate,
  variant = 'light',
  accent = 'orange',
}: LogisticsOrderHistoryListProps) {
  const isDark = variant === 'dark';

  const activePillClass =
    accent === 'blue'
      ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
      : accent === 'emerald'
      ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
      : 'bg-orange-600 text-white border-orange-600 shadow-sm';

  const detailBtnClass =
    accent === 'blue'
      ? 'bg-blue-600 hover:bg-blue-700 text-white'
      : accent === 'emerald'
      ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
      : 'bg-orange-600 hover:bg-orange-700 text-white';

  return (
    <div className="space-y-4">
      {/* Thanh bộ lọc trạng thái lịch sử */}
      <div
        className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          isDark
            ? 'bg-slate-800 border-slate-700 text-slate-100'
            : 'bg-white border-slate-200 text-slate-900 shadow-xs'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`text-xs font-black uppercase flex items-center gap-1.5 mr-1 ${
              isDark ? 'text-slate-300' : 'text-slate-700'
            }`}
          >
            <History className="w-4 h-4" />
            Lọc trạng thái:
          </span>
          {statusOptions.map((opt) => {
            const isActive = statusFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onStatusFilterChange(opt.value)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  isActive
                    ? activePillClass
                    : isDark
                    ? 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onRefetch}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer shrink-0 ${
            isDark
              ? 'bg-slate-700 border-slate-600 text-slate-200 hover:bg-slate-600'
              : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Tải Lại Lịch Sử</span>
        </button>
      </div>

      {/* Trạng thái đang tải / Lỗi / Rỗng / Danh sách */}
      {loading ? (
        <div
          className={`py-16 text-center space-y-3 rounded-2xl border ${
            isDark
              ? 'bg-slate-800/60 border-slate-700 text-slate-300'
              : 'bg-white border-slate-200 text-slate-500'
          }`}
        >
          <div className="w-9 h-9 border-4 border-current border-t-transparent rounded-full animate-spin mx-auto opacity-80" />
          <p className="text-xs font-bold">Đang tải lịch sử đơn hàng đã xử lý...</p>
        </div>
      ) : error ? (
        <div
          className={`py-12 px-6 text-center space-y-2 rounded-2xl border ${
            isDark
              ? 'bg-rose-950/30 border-rose-800 text-rose-200'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          <AlertCircle className="w-10 h-10 mx-auto" />
          <p className="font-bold text-sm">Không thể tải lịch sử đơn hàng</p>
          <p className="text-xs opacity-90">{error}</p>
        </div>
      ) : orders.length === 0 ? (
        <div
          className={`py-16 text-center space-y-2 rounded-2xl border ${
            isDark
              ? 'bg-slate-800/60 border-slate-700 text-slate-400'
              : 'bg-white border-slate-200 text-slate-400'
          }`}
        >
          <PackageCheck className="w-12 h-12 mx-auto opacity-50" />
          <p className="font-bold text-sm">Chưa có đơn hàng nào trong mục lịch sử này</p>
          <p className="text-xs opacity-80">
            Các đơn hàng sau khi được xác nhận bàn giao hoặc giao thành công sẽ tự động lưu tại đây.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => {
            const badge = getHistoryStatusBadge(order.status, isDark);
            const shipperName = order.assignedShipper?.name || order.shipperName;
            const shipperPhone = order.assignedShipper?.phoneNumber || order.shipperPhone;

            return (
              <div
                key={order.id}
                className={`rounded-2xl border p-4 sm:p-5 transition-all ${
                  isDark
                    ? 'bg-slate-800 border-slate-700 hover:border-slate-500 text-slate-100'
                    : 'bg-white border-slate-200 hover:shadow-md text-slate-900 shadow-xs'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3 mb-3 border-dashed border-slate-200/30 dark:border-slate-700">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className={`font-mono font-black text-sm ${
                        isDark ? 'text-emerald-400' : 'text-slate-900'
                      }`}
                    >
                      #{order.orderCode}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                    {order.trackingCode && (
                      <span
                        className={`font-mono text-[11px] font-bold px-2 py-0.5 rounded border ${
                          isDark
                            ? 'bg-slate-900 text-cyan-300 border-slate-700'
                            : 'bg-slate-50 text-cyan-700 border-slate-200'
                        }`}
                      >
                        {order.trackingCode}
                      </span>
                    )}
                  </div>

                  <span
                    className={`text-[11px] flex items-center gap-1 ${
                      isDark ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    Cập nhật: {formatDate(order.updatedAt)}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="space-y-1">
                    <span
                      className={`text-[10px] font-black uppercase block ${
                        isDark ? 'text-slate-400' : 'text-slate-500'
                      }`}
                    >
                      Người Nhận &amp; Điểm Giao
                    </span>
                    <p className="font-bold">
                      {order.shippingAddress?.fullName || order.customerName || 'Khách hàng'}
                    </p>
                    <p
                      className={`flex items-center gap-1 text-[11px] ${
                        isDark ? 'text-slate-300' : 'text-slate-600'
                      }`}
                    >
                      <Phone className="w-3 h-3 shrink-0" />
                      <span>{order.shippingAddress?.phone || order.customerPhone || '---'}</span>
                    </p>
                    <p
                      className={`flex items-start gap-1 text-[11px] ${
                        isDark ? 'text-slate-300' : 'text-slate-600'
                      }`}
                    >
                      <MapPin className="w-3 h-3 shrink-0 mt-0.5 text-orange-500" />
                      <span className="line-clamp-2">
                        {order.shippingAddress?.address}, {order.shippingAddress?.city}
                      </span>
                    </p>
                  </div>

                  <div className="space-y-1">
                    <span
                      className={`text-[10px] font-black uppercase block ${
                        isDark ? 'text-slate-400' : 'text-slate-500'
                      }`}
                    >
                      Đơn Vị Bàn Giao / Shipper
                    </span>
                    {shipperName ? (
                      <p
                        className={`font-bold flex items-center gap-1.5 ${
                          isDark ? 'text-emerald-300' : 'text-slate-800'
                        }`}
                      >
                        <Truck className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {shipperName} {shipperPhone ? `(${shipperPhone})` : ''}
                        </span>
                      </p>
                    ) : (
                      <p className={isDark ? 'text-slate-400' : 'text-slate-500'}>
                        Chưa gán tài xế chặng cuối
                      </p>
                    )}
                    {order.ghnStationName && (
                      <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                        Bưu cục: {order.ghnStationName}
                      </p>
                    )}
                    <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      Số sản phẩm: {order.items?.length || 0} mặt hàng
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row md:flex-col justify-between md:items-end gap-2">
                    <div className="md:text-right">
                      <span
                        className={`text-[10px] font-black uppercase block ${
                          isDark ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        Giá Trị Đơn Hàng ({order.paymentMethod})
                      </span>
                      <span
                        className={`text-base font-black ${
                          isDark ? 'text-emerald-400' : 'text-orange-600'
                        }`}
                      >
                        {formatCurrency(order.finalAmount)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectOrder(order)}
                      className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl font-extrabold text-xs shadow-sm transition-all cursor-pointer ${detailBtnClass}`}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Xem Chi Tiết Đơn</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Phân trang */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            disabled={page === 0}
            onClick={() => onPageChange(Math.max(0, page - 1))}
            className={`p-2 rounded-xl border disabled:opacity-40 cursor-pointer ${
              isDark
                ? 'bg-slate-800 border-slate-700 text-slate-200'
                : 'bg-white border-slate-200 text-slate-700'
            }`}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className={`text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
            Trang {page + 1} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages - 1}
            onClick={() => onPageChange(Math.min(totalPages - 1, page + 1))}
            className={`p-2 rounded-xl border disabled:opacity-40 cursor-pointer ${
              isDark
                ? 'bg-slate-800 border-slate-700 text-slate-200'
                : 'bg-white border-slate-200 text-slate-700'
            }`}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
