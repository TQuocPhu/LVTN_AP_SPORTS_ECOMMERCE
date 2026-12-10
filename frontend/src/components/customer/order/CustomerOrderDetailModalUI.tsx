'use client';

import React from 'react';
import Link from 'next/link';
import {
  X,
  Eye,
  ShoppingBag,
  ShoppingCart,
  Warehouse,
  MapPin,
  CreditCard,
  Banknote,
  Package,
  Tag,
  History,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Clock,
  CircleCheck,
  RefreshCw,
  Phone,
  User,
  Star,
  Check,
  Truck,
  MessageSquare,
  Printer,
} from 'lucide-react';
import { OrderResponse, OrderItem } from '@/types/order';
import { STORE_LOCATION_CONSTANTS } from '@/constants/location-constants';
import { LogisticsMapWrapper } from '@/components/common/map/LogisticsMapWrapper';
import { calculateRealTimeProgress } from '@/utils/logistics-sync';
import { calculateOrderDistanceKm } from '@/utils/geo-distance';
import { OrderItemToReview } from '@/hooks/useCustomerOrderReviewModal';
import { getCustomerOrderStatusMeta } from '@/constants/customer-order-status';

interface CustomerOrderDetailModalUIProps {
  isOpen: boolean;
  order: OrderResponse | null;
  progressPercentage?: number;
  canRetryVNPay?: boolean;
  retryingVNPay?: boolean;
  onRetryVNPay?: (orderCode: string) => void;
  canReorder?: boolean;
  reordering?: boolean;
  onReorder?: (orderCode: string) => void;
  canCancel?: boolean;
  canReturn?: boolean;
  returnEligibilityNote?: string | null;
  onOpenInvoice?: (order: OrderResponse) => void;
  onClose: () => void;
  onOpenActionModal: (type: 'cancel' | 'return' | 'complete', order: OrderResponse) => void;
  onOpenReviewModal?: (item: OrderItemToReview) => void;
  onOpenDeliveryReviewModal?: (order: OrderResponse) => void;
  formatCurrency: (val?: number) => string;
  formatDate: (dateStr?: string) => string;
}

export function CustomerOrderDetailModalUI({
  isOpen,
  order,
  progressPercentage,
  canRetryVNPay = false,
  retryingVNPay = false,
  onRetryVNPay,
  canReorder = false,
  reordering = false,
  onReorder,
  canCancel = false,
  canReturn = false,
  returnEligibilityNote,
  onOpenInvoice,
  onClose,
  onOpenActionModal,
  onOpenReviewModal,
  onOpenDeliveryReviewModal,
  formatCurrency,
  formatDate,
}: CustomerOrderDetailModalUIProps) {
  if (!isOpen || !order) return null;

  const currentStatus = order.status?.toLowerCase() || '';

  // Tính tiến trình di chuyển thực tế (ưu tiên giá trị tick mỗi 2 giây từ hook)
  const distKm = calculateOrderDistanceKm(
    order.gpsLatitude || order.shippingAddress?.latitude,
    order.gpsLongitude || order.shippingAddress?.longitude
  );
  const simProgress =
    typeof progressPercentage === 'number'
      ? progressPercentage
      : calculateRealTimeProgress(order.status, order.updatedAt, distKm);

  // Stepper helper
  const getStepIdx = (status: string) => {
    switch (status) {
      case 'pending':
        return 0;
      case 'confirmed':
        return 1;
      case 'processing':
        return 2;
      case 'shipped':
        return 3;
      case 'shipping':
        return 4;
      case 'delivered':
      case 'completed':
        return 5;
      default:
        return 0;
    }
  };

  const stepIdx = getStepIdx(currentStatus);

  const renderVariantAttributes = (attrStr?: string) => {
    if (!attrStr) return null;
    try {
      if (attrStr.startsWith('{')) {
        const parsed = JSON.parse(attrStr);
        return Object.entries(parsed).map(([k, v], idx) => (
          <span
            key={idx}
            className="px-1.5 py-0.5 rounded bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 text-[10px] font-medium border border-orange-200 dark:border-orange-800"
          >
            {k}: {String(v)}
          </span>
        ));
      }
    } catch {
      // String fallback
    }
    return (
      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-medium border border-slate-200 dark:border-slate-700">
        {attrStr}
      </span>
    );
  };

  const isCancelable = canCancel;
  const isReturnable = canReturn;
  const isTerminalAborted = ['cancelled', 'returned', 'payment_failed'].includes(currentStatus);
  const statusMeta = getCustomerOrderStatusMeta(order.status);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 w-full max-w-4xl rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col my-auto transition-colors">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-500/10 text-orange-600 dark:text-orange-400 flex items-center justify-center font-black border border-orange-500/20">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-black uppercase tracking-tight">
                  Đơn Hàng #{order.orderCode}
                </h3>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase border ${statusMeta.badgeClass}`}>
                  {statusMeta.label}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ngày đặt: {formatDate(order.createdAt)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto custom-thin-scrollbar space-y-6 text-xs">
          {/* Stepper Timeline hoặc Banner Trạng Thái Kết Thúc (cancelled / returned / payment_failed) */}
          {isTerminalAborted ? (
            <div
              className={`p-4 rounded-xl border flex items-center gap-3 ${
                currentStatus === 'cancelled'
                  ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300'
                  : currentStatus === 'returned'
                  ? 'bg-orange-50 dark:bg-orange-950/40 border-orange-200 dark:border-orange-800/60 text-orange-700 dark:text-orange-300'
                  : 'bg-slate-100 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              {currentStatus === 'returned' ? (
                <RotateCcw className="w-5 h-5 shrink-0" />
              ) : (
                <XCircle className="w-5 h-5 shrink-0" />
              )}
              <div>
                <p className="font-black text-xs uppercase tracking-wide">{statusMeta.label}</p>
                <p className="text-[11px] opacity-90 mt-0.5">
                  {currentStatus === 'cancelled'
                    ? 'Đơn hàng này đã bị hủy và kết thúc quy trình xử lý.'
                    : currentStatus === 'returned'
                    ? 'Đơn hàng đã được ghi nhận trả hàng / hoàn tiền.'
                    : 'Giao dịch thanh toán VNPay cho đơn hàng này chưa hoàn tất hoặc đã hết hạn.'}
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-center text-[10px] font-bold uppercase">
              {[
                { key: 'pending', label: '1. Chờ Duyệt', icon: Clock },
                { key: 'confirmed', label: '2. Đã Duyệt', icon: CheckCircle2 },
                { key: 'processing', label: '3. Đóng Gói', icon: Warehouse },
                { key: 'shipped', label: '4. Gửi GHN', icon: Package },
                { key: 'shipping', label: '5. Đang Giao', icon: RefreshCw },
                { key: 'delivered', label: '6. Đã Giao', icon: CircleCheck },
              ].map((step, idx) => {
                const Icon = step.icon;
                const isActive = idx <= stepIdx;
                const isCurrent = idx === stepIdx;

                return (
                  <div
                    key={step.key}
                    className={`p-2 rounded-xl border transition-all ${
                      isCurrent
                        ? 'bg-orange-500 text-white border-orange-400 shadow-sm ring-2 ring-orange-500/20'
                        : isActive
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                        : 'bg-slate-50 dark:bg-slate-800/40 text-slate-400 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 mx-auto mb-1" />
                    <span className="block truncate">{step.label}</span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Store Warehouse Origin vs Recipient Address Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Store Hub */}
            <div className="p-4 rounded-xl bg-orange-500/5 border border-orange-500/20 space-y-1.5">
              <span className="text-[11px] font-black uppercase text-orange-600 dark:text-orange-400 flex items-center gap-1.5">
                <Warehouse className="w-4 h-4" /> Kho Bãi Xuất Hàng Shop
              </span>
              <h4 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                {STORE_LOCATION_CONSTANTS.STORE_NAME}
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {STORE_LOCATION_CONSTANTS.STORE_ADDRESS}
              </p>
            </div>

            {/* Recipient Destination */}
            <div className="p-4 rounded-xl bg-emerald-500/5 border border-emerald-500/20 space-y-1.5">
              <span className="text-[11px] font-black uppercase text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                <MapPin className="w-4 h-4" /> Nơi Nhận Hàng Của Bạn
              </span>
              <h4 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                {order.shippingAddress?.fullName || 'Khách hàng'} (
                {order.shippingAddress?.phone || '---'})
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {order.shippingAddress?.address}, {order.shippingAddress?.city}
              </p>
            </div>
          </div>

          {/* Logistics OSRM Road Map (chỉ hiển thị từ lúc đã duyệt tới hoàn thành) */}
          {['confirmed', 'processing', 'shipped', 'shipping', 'delivered', 'completed'].includes(
            order.status?.toLowerCase() || ''
          ) && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-black uppercase text-[11px] text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-orange-500" />
                Bản Đồ Định Vị & Lộ Trình Giao Hàng Real-Time
              </span>
              {order.trackingCode && (
                <span className="font-mono text-[10px] font-bold text-cyan-600 dark:text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded border border-cyan-500/20">
                  Mã vận đơn: {order.trackingCode}
                </span>
              )}
            </div>

            <LogisticsMapWrapper
              orderId={order.id}
              orderCode={order.orderCode}
              originLat={STORE_LOCATION_CONSTANTS.STORE_GPS_LATITUDE}
              originLng={STORE_LOCATION_CONSTANTS.STORE_GPS_LONGITUDE}
              originName={STORE_LOCATION_CONSTANTS.STORE_NAME}
              originAddress={STORE_LOCATION_CONSTANTS.STORE_ADDRESS}
              destLat={order.gpsLatitude}
              destLng={order.gpsLongitude}
              destName={order.shippingAddress?.fullName}
              destAddress={`${order.shippingAddress?.address || ''}, ${
                order.shippingAddress?.city || ''
              }`}
              orderStatus={order.status}
              progressPercentage={simProgress}
              trackingCode={order.trackingCode}
              height="320px"
            />
          </div>
          )}

          {/* Products List */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-black uppercase text-[11px] text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Package className="w-4 h-4 text-orange-500" />
                Sản Phẩm Trong Đơn Hàng
              </span>

              {order.packVerified && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Kiện hàng đã kiểm đếm Barcode niêm phong</span>
                </span>
              )}
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[10px] font-black uppercase text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4">Sản Phẩm</th>
                    <th className="py-2.5 px-4">Mã QR</th>
                    <th className="py-2.5 px-4">Đơn Giá</th>
                    <th className="py-2.5 px-4 text-center">Số Lượng</th>
                    <th className="py-2.5 px-4 text-right">Thành Tiền</th>
                    {['delivered', 'completed'].includes(currentStatus) && (
                      <th className="py-2.5 px-4 text-center">Đánh Giá</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {order.items?.map((item: OrderItem, idx: number) => {
                    const effectiveBarcode = item.barcode || item.sku || 'N/A';
                    const productQrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(
                      typeof window !== 'undefined'
                        ? `${window.location.origin}/products/${item.productSlug}`
                        : `http://localhost:3000/products/${item.productSlug}`
                    )}`;

                    return (
                      <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            {item.image ? (
                              <img
                                src={item.image}
                                alt={item.productName}
                                className="w-10 h-10 object-cover rounded-lg border border-slate-200 dark:border-slate-700"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center font-bold text-slate-400">
                                SP
                              </div>
                            )}
                            <div>
                              <p className="font-bold text-slate-900 dark:text-slate-100">
                                {item.productName}
                              </p>
                              <div className="flex flex-wrap items-center gap-1 mt-1">
                                {item.sku && (
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 text-[10px] font-mono border border-slate-200 dark:border-slate-700">
                                    SKU: {item.sku}
                                  </span>
                                )}
                                {item.attributes && renderVariantAttributes(item.attributes)}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <img
                              src={productQrUrl}
                              alt="QR tra cứu"
                              className="w-8 h-8 rounded border border-slate-200 dark:border-slate-700 p-0.5 bg-white shrink-0"
                              title="Quét mã QR để tra cứu thông tin sản phẩm và bảo hành"
                            />
                            <div className="font-mono text-[11px] font-bold text-slate-700 dark:text-slate-300">
                              {effectiveBarcode}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 font-semibold">{formatCurrency(item.price)}</td>
                      <td className="py-3 px-4 text-center font-bold">x{item.quantity}</td>
                      <td className="py-3 px-4 text-right font-black">
                        {formatCurrency(item.price * item.quantity)}
                      </td>
                      {['delivered', 'completed'].includes(currentStatus) && (
                        <td className="py-3 px-4 text-center">
                          {(item.isReviewed || (item as OrderItem & { reviewed?: boolean }).reviewed) ? (
                            <div className="inline-flex items-center gap-1.5 flex-wrap justify-center">
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 font-bold text-[11px] select-none">
                                <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                <span>Đã đánh giá</span>
                              </span>
                              <Link
                                href={`/products/${item.productSlug || item.productId}`}
                                onClick={onClose}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-bold text-[11px] transition-all"
                              >
                                <Eye className="w-3 h-3" />
                                <span>Xem đánh giá</span>
                              </Link>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenReviewModal?.({
                                  id: item.id || 0,
                                  productId: item.productId || 0,
                                  productName: item.productName || '',
                                  productImage: item.image,
                                  variantSize: item.size,
                                  variantColor: item.color,
                                  attributes: item.attributes,
                                  price: item.price,
                                  quantity: item.quantity,
                                });
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-[11px] shadow-sm transition-all cursor-pointer"
                            >
                              <Star className="w-3.5 h-3.5 fill-white" />
                              <span>Đánh Giá</span>
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Payment & Financial Breakdown Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Payment Method Details */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-2">
              <span className="font-black uppercase text-[11px] text-orange-600 dark:text-orange-400 flex items-center gap-1.5">
                <CreditCard className="w-4 h-4" /> Thanh Toán
              </span>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-500">Hình thức:</span>
                <span className="font-bold">
                  {order.paymentMethod === 'VNPAY' ? 'VNPay Sandbox' : 'COD (Tiền mặt)'}
                </span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-500">Trạng thái thanh toán:</span>
                {(() => {
                  const p = order.paymentStatus?.toLowerCase();
                  if (p === 'completed') {
                    return <span className="font-bold text-emerald-600 dark:text-emerald-400">Đã thanh toán</span>;
                  }
                  if (p === 'refunded') {
                    return <span className="font-bold text-cyan-600 dark:text-cyan-400">Đã hoàn tiền</span>;
                  }
                  if (p === 'failed') {
                    return <span className="font-bold text-rose-600 dark:text-rose-400">Thanh toán thất bại</span>;
                  }
                  return <span className="font-bold text-amber-600 dark:text-amber-400">Chờ thanh toán</span>;
                })()}
              </div>
            </div>

            {/* Staff & Shipper Logistics Info */}
            {(order.staffName || order.shipperName) && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <span className="font-black uppercase text-[10px] text-slate-500 tracking-wider block">
                  Đơn Vị Xử Lý & Vận Chuyển
                </span>
                {order.staffName && (
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-slate-500">Nhân viên xác nhận:</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {order.staffName} (AP Sports)
                    </span>
                  </div>
                )}
                {order.shipperName &&
                  ['shipped', 'shipping', 'delivered', 'completed'].includes(
                    order.status?.toLowerCase() || ''
                  ) && (
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-slate-500">Tài xế giao hàng:</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {order.shipperName} {order.shipperPhone ? `(${order.shipperPhone})` : ''} - GHN
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Financial Summary */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex justify-between text-slate-500">
                <span>Tạm tính:</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {formatCurrency(order.totalPrice)}
                </span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Phí vận chuyển (GHN):</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {formatCurrency(order.shippingFee)}
                </span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Giảm giá voucher:</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  -{formatCurrency(order.discountAmount)}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-between items-center">
                <span className="font-black text-slate-900 dark:text-slate-100 uppercase">
                  Tổng Tiền:
                </span>
                <span className="text-base font-black text-orange-600 dark:text-orange-400">
                  {formatCurrency(order.finalAmount)}
                </span>
              </div>
            </div>

            {/* Khối hiển thị đánh giá chất lượng giao hàng & shipper (nếu khách đã gửi) */}
            {order.deliveryReview && (
              <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/20 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-black text-slate-900 dark:text-slate-100 flex items-center gap-1.5 text-xs">
                    <Truck className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                    <span>Đánh Giá Giao Hàng Của Bạn</span>
                  </span>
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`w-3.5 h-3.5 ${
                          s <= (order.deliveryReview?.rating || 0)
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-slate-300 dark:text-slate-700'
                        }`}
                      />
                    ))}
                  </div>
                </div>
                {order.deliveryReview.tags && order.deliveryReview.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {order.deliveryReview.tags.map((t) => (
                      <span
                        key={t}
                        className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white dark:bg-slate-800 border border-amber-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                )}
                {order.deliveryReview.comment && (
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    “{order.deliveryReview.comment}”
                  </p>
                )}
                {order.deliveryReview.adminReply && (
                  <div className="mt-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-2.5 text-xs">
                    <div className="font-bold text-orange-600 dark:text-orange-400 flex items-center gap-1 mb-0.5">
                      <MessageSquare className="w-3 h-3" />
                      <span>
                        Phản hồi từ CSKH ({order.deliveryReview.repliedByName || 'AP Sports'})
                      </span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-300">
                      {order.deliveryReview.adminReply}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Action Buttons inside Modal */}
          {(isCancelable ||
            isReturnable ||
            Boolean(returnEligibilityNote) ||
            currentStatus === 'delivered' ||
            (currentStatus === 'completed' && !order.deliveryReview && Boolean(onOpenDeliveryReviewModal)) ||
            canRetryVNPay ||
            (canReorder && Boolean(onReorder)) ||
            Boolean(onOpenInvoice)) && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              {returnEligibilityNote && (
                <div
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl text-[11px] font-semibold border ${
                    isReturnable
                      ? 'bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/50'
                      : 'bg-slate-100 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>{returnEligibilityNote}</span>
                </div>
              )}
              <div className="flex flex-wrap justify-end gap-2">
              {onOpenInvoice && (
                <button
                  type="button"
                  onClick={() => onOpenInvoice(order)}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs shadow-xs transition-all cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>In Hóa Đơn (B300 / A4)</span>
                </button>
              )}
              {canRetryVNPay && onRetryVNPay && (
                <button
                  type="button"
                  disabled={retryingVNPay}
                  onClick={() => onRetryVNPay(order.orderCode)}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition-all cursor-pointer disabled:opacity-50"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>
                    {retryingVNPay ? 'Đang Khởi Tạo VNPay...' : 'Thanh Toán Lại Bằng VNPay'}
                  </span>
                </button>
              )}

              {canReorder && onReorder && (
                <button
                  type="button"
                  disabled={reordering}
                  onClick={() => onReorder(order.orderCode)}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-600 text-white font-bold text-xs shadow-sm transition-all cursor-pointer disabled:opacity-50"
                >
                  <ShoppingCart className="w-4 h-4" />
                  <span>{reordering ? 'Đang Thêm Vào Giỏ...' : 'Mua Lại Đơn Này'}</span>
                </button>
              )}

              {isCancelable && (
                <button
                  type="button"
                  onClick={() => onOpenActionModal('cancel', order)}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-sm transition-all cursor-pointer"
                >
                  <XCircle className="w-4 h-4" />
                  <span>Hủy Đơn Hàng Này</span>
                </button>
              )}

              {currentStatus === 'delivered' && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenActionModal('complete', order);
                  }}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition-all cursor-pointer"
                >
                  <CircleCheck className="w-4 h-4" />
                  <span>Đã Nhận Được Hàng</span>
                </button>
              )}

              {currentStatus === 'completed' && !order.deliveryReview && onOpenDeliveryReviewModal && (
                <button
                  type="button"
                  onClick={() => onOpenDeliveryReviewModal(order)}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs shadow-sm transition-all cursor-pointer"
                >
                  <Star className="w-4 h-4" />
                  <span>Đánh Giá Giao Hàng & Shipper</span>
                </button>
              )}

              {isReturnable && (
                <button
                  type="button"
                  onClick={() => onOpenActionModal('return', order)}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-sm transition-all cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Yêu Cầu Trả Hàng / Hoàn Tiền</span>
                </button>
              )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
