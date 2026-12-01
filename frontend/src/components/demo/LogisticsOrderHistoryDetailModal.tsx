'use client';

import React from 'react';
import {
  X,
  Package,
  MapPin,
  Phone,
  Truck,
  Building2,
  Clock,
  CheckCircle2,
  CreditCard,
  History,
  ShieldCheck,
} from 'lucide-react';
import { AdminOrderDetail } from '@/types/admin-order';

interface LogisticsOrderHistoryDetailModalProps {
  order: AdminOrderDetail | null;
  onClose: () => void;
  formatCurrency: (val?: number) => string;
  formatDate: (dateStr?: string) => string;
  variant?: 'light' | 'dark';
}

export function LogisticsOrderHistoryDetailModal({
  order,
  onClose,
  formatCurrency,
  formatDate,
  variant = 'light',
}: LogisticsOrderHistoryDetailModalProps) {
  if (!order) return null;

  const isDark = variant === 'dark';
  const normalizedStatus = (order.status || '').toLowerCase();
  const isFinished =
    normalizedStatus === 'delivered' ||
    normalizedStatus === 'completed' ||
    normalizedStatus === 'returned';
  const shipperName = order.assignedShipper?.name || order.shipperName;
  const shipperPhone = order.assignedShipper?.phoneNumber || order.shipperPhone;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
      <div
        className={`w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border shadow-2xl ${
          isDark
            ? 'bg-slate-900 border-slate-700 text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Header */}
        <div
          className={`sticky top-0 z-10 flex items-center justify-between px-5 py-4 border-b ${
            isDark
              ? 'bg-slate-800 border-slate-700'
              : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Package className="w-5 h-5 text-emerald-500" />
            <div>
              <h3 className="text-sm font-black uppercase tracking-tight">
                Chi Tiết Lịch Sử Đơn #{order.orderCode}
              </h3>
              <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Mã vận đơn: {order.trackingCode || 'GHN-LOGISTICS'} • Trạng thái:{' '}
                <strong className="uppercase">{order.status}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết lịch sử"
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              isDark
                ? 'text-slate-400 hover:bg-slate-700 hover:text-white'
                : 'text-slate-500 hover:bg-slate-200 hover:text-slate-800'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body — Không render Bản đồ GPS đối với đơn hàng lịch sử / đã hoàn tất */}
        <div className="p-5 space-y-4 text-xs">
          {/* Thông báo bảo mật & tối giản bản đồ GPS cho đơn lịch sử */}
          <div
            className={`px-3.5 py-2.5 rounded-xl border flex items-center gap-2 ${
              isDark
                ? 'bg-emerald-950/40 border-emerald-800/70 text-emerald-300'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              {isFinished
                ? 'Đơn hàng đã hoàn tất chặng giao — Bản đồ theo dõi GPS trực tiếp đã được ẩn để giữ giao diện tra cứu gọn nhẹ và bảo mật dữ liệu.'
                : 'Chế độ xem tóm tắt lịch sử luân chuyển đơn hàng (dữ liệu liên hệ khách hàng đã được che chắn).'}
            </span>
          </div>

          {/* Thông tin người nhận & đơn vị vận chuyển */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div
              className={`p-3.5 rounded-xl border space-y-1.5 ${
                isDark
                  ? 'bg-slate-800/70 border-slate-700'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <span className="text-[10px] font-black uppercase text-orange-500 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" /> Thông Tin Giao Nhận
              </span>
              <p className="font-bold text-sm">
                {order.shippingAddress?.fullName || order.customerName || 'Khách hàng'}
              </p>
              <p className={`flex items-center gap-1 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                <Phone className="w-3.5 h-3.5" />
                <span>{order.shippingAddress?.phone || order.customerPhone || '---'}</span>
              </p>
              <p className={isDark ? 'text-slate-300' : 'text-slate-600'}>
                {order.shippingAddress?.address}, {order.shippingAddress?.city}
              </p>
            </div>

            <div
              className={`p-3.5 rounded-xl border space-y-1.5 ${
                isDark
                  ? 'bg-slate-800/70 border-slate-700'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <span className="text-[10px] font-black uppercase text-blue-500 flex items-center gap-1">
                <Truck className="w-3.5 h-3.5" /> Bưu Cục &amp; Shipper Phụ Trách
              </span>
              <p className="font-bold flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-slate-400" />
                <span>{order.ghnStationName || 'Hệ thống Bưu cục GHN'}</span>
              </p>
              {shipperName ? (
                <p className={isDark ? 'text-emerald-300 font-bold' : 'text-slate-800 font-bold'}>
                  Tài xế: {shipperName} {shipperPhone ? `(${shipperPhone})` : ''}
                </p>
              ) : (
                <p className={isDark ? 'text-slate-400' : 'text-slate-500'}>
                  Chưa phân công tài xế chặng cuối
                </p>
              )}
              <p className={`flex items-center gap-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                <Clock className="w-3.5 h-3.5" />
                <span>Tạo đơn: {formatDate(order.createdAt)}</span>
              </p>
            </div>
          </div>

          {/* Danh sách sản phẩm */}
          <div
            className={`rounded-xl border overflow-hidden ${
              isDark ? 'border-slate-700' : 'border-slate-200'
            }`}
          >
            <div
              className={`px-3.5 py-2.5 font-black uppercase text-[10px] border-b ${
                isDark
                  ? 'bg-slate-800 border-slate-700 text-slate-300'
                  : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              Danh Sách Sản Phẩm ({order.items?.length || 0})
            </div>
            <div className="divide-y divide-slate-200/20 dark:divide-slate-800">
              {(order.items || []).map((item, idx) => (
                <div key={item.id || idx} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-bold">{item.productName}</p>
                    <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      SL: x{item.quantity}
                      {item.size ? ` • Size: ${item.size}` : ''}
                      {item.color ? ` • Màu: ${item.color}` : ''}
                    </p>
                  </div>
                  <span className="font-extrabold shrink-0">
                    {formatCurrency((item.price || 0) * (item.quantity || 1))}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Tổng tiền & Thanh toán */}
          <div
            className={`p-3.5 rounded-xl border space-y-1.5 ${
              isDark ? 'bg-slate-800/70 border-slate-700' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="flex justify-between">
              <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>Phương thức thanh toán:</span>
              <span className="font-bold flex items-center gap-1">
                <CreditCard className="w-3.5 h-3.5" />
                {order.paymentMethod} ({order.paymentStatus})
              </span>
            </div>
            <div className="flex justify-between">
              <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>Phí vận chuyển:</span>
              <span className="font-bold">{formatCurrency(order.shippingFee)}</span>
            </div>
            <div className="flex justify-between pt-1.5 border-t border-slate-200/30 dark:border-slate-700 items-center">
              <span className="font-black uppercase">Tổng giá trị thu / đơn hàng:</span>
              <span className="text-base font-black text-emerald-500">
                {formatCurrency(order.finalAmount)}
              </span>
            </div>
          </div>

          {/* Nhật ký trạng thái bàn giao */}
          {order.statusHistories && order.statusHistories.length > 0 && (
            <div
              className={`p-3.5 rounded-xl border space-y-2.5 ${
                isDark ? 'bg-slate-800/50 border-slate-700' : 'bg-white border-slate-200'
              }`}
            >
              <span className="text-[10px] font-black uppercase flex items-center gap-1.5 text-cyan-500">
                <History className="w-3.5 h-3.5" /> Nhật Ký Hành Trình Đơn Hàng
              </span>
              <div className="space-y-2">
                {order.statusHistories.map((h) => (
                  <div
                    key={h.id}
                    className={`flex items-start gap-2.5 text-[11px] pb-2 border-b last:border-b-0 last:pb-0 ${
                      isDark ? 'border-slate-700/70' : 'border-slate-100'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                    <div className="flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-extrabold uppercase">{h.status}</span>
                        <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>
                          {formatDate(h.createdAt)}
                        </span>
                      </div>
                      {h.note && (
                        <p className={isDark ? 'text-slate-300' : 'text-slate-600'}>{h.note}</p>
                      )}
                      {h.changedByName && (
                        <p className={`text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                          Thực hiện bởi: {h.changedByName} {h.changedByRole ? `(${h.changedByRole})` : ''}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className={`px-5 py-3.5 border-t flex justify-end ${
            isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'
          }`}
        >
          <button
            type="button"
            onClick={onClose}
            className={`px-5 py-2 rounded-xl font-bold text-xs cursor-pointer transition-all ${
              isDark
                ? 'bg-slate-700 hover:bg-slate-600 text-white'
                : 'bg-slate-800 hover:bg-slate-900 text-white'
            }`}
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
