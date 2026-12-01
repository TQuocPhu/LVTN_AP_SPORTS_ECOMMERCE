'use client';

import React from 'react';
import {
  Smartphone,
  Truck,
  CheckCircle2,
  MapPin,
  Phone,
  RefreshCw,
  ShieldCheck,
  History,
  Package,
  Navigation,
  AlertCircle,
  AlertTriangle,
  RotateCcw,
  X,
} from 'lucide-react';
import { useDemoLogistics } from '@/hooks/useDemoLogistics';
import { STORE_LOCATION_CONSTANTS } from '@/constants/location-constants';
import { LogisticsMapWrapper } from '@/components/common/map/LogisticsMapWrapper';
import { LogisticsOrderHistoryList } from './LogisticsOrderHistoryList';
import { LogisticsOrderHistoryDetailModal } from './LogisticsOrderHistoryDetailModal';

const QUICK_INCIDENT_REASONS = [
  'Phương tiện gặp sự cố / Hỏng xe giữa đường',
  'Quá tải chuyến / Cần bàn giao sang xe khác tại trạm',
  'Tài xế gặp sự cố sức khỏe đột xuất',
  'Thời tiết xấu / Đường ngập không thể tiếp tục di chuyển',
];

const SHIPPER_HISTORY_STATUS_OPTIONS = [
  { value: 'ALL', label: 'Tất Cả' },
  { value: 'delivered', label: 'Đã Giao Thành Công (delivered)' },
  { value: 'completed', label: 'Khách Đã Nhận Hàng (completed)' },
  { value: 'returned', label: 'Trả Hàng / Hoàn Hàng (returned)' },
];

export function ShipperAppPortalContentUI() {
  const {
    orders,
    assignedShippedOrders,
    shippedProvinceGroups,
    batchStartingKey,
    handleBatchStartDelivery,
    loading,
    updatingId,
    refetch,
    handleUpdateStatus,
    getOrderProgress,
    orderToReportIncident,
    incidentReason,
    incidentError,
    handleOpenIncidentModal,
    handleCloseIncidentModal,
    handleIncidentReasonChange,
    handleConfirmReturnToStation,
    activeTab,
    handleTabChange,
    historyOrders,
    loadingHistory,
    historyError,
    historyStatusFilter,
    handleHistoryStatusFilterChange,
    historyPage,
    historyTotalPages,
    setHistoryPage,
    refetchHistory,
    selectedHistoryOrder,
    handleOpenHistoryDetailModal,
    handleCloseHistoryDetailModal,
    formatCurrency,
    formatDate,
  } = useDemoLogistics('shipping');

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 font-sans pb-12">
      {/* App Top Bar */}
      <header className="bg-slate-800 border-b border-slate-700 px-6 py-4 sticky top-0 z-20 shadow-lg">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center font-black">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-emerald-400 text-slate-950 font-black text-[10px] uppercase">
                  Portal 3 / GHN App
                </span>
                <h1 className="text-base font-black text-white tracking-tight">
                  GHN Express Mobile App (Shipper Portal)
                </h1>
              </div>
              <p className="text-[11px] text-slate-400">
                Ứng dụng điều khiển xe giao hàng (Đồng bộ thời gian thực 60km/h đa thiết bị qua Backend)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={activeTab === 'history' ? refetchHistory : refetch}
              className="p-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-200 transition-all cursor-pointer"
              title="Cập nhật danh sách đơn"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Container - Centered Mobile Interface Layout */}
      <main className="max-w-3xl mx-auto px-4 pt-6 space-y-4">
        {/* Thanh chuyển tab App Shipper: Đơn đang giao / Lịch sử đơn đã giao */}
        <div className="grid grid-cols-2 gap-2 bg-slate-800 p-1.5 rounded-2xl border border-slate-700">
          <button
            type="button"
            onClick={() => handleTabChange('active')}
            className={`inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-black transition-all cursor-pointer ${
              activeTab === 'active'
                ? 'bg-emerald-600 text-white shadow-md'
                : 'text-slate-300 hover:bg-slate-700/60'
            }`}
          >
            <Truck className="w-4 h-4" />
            <span>
              Đơn Hiện Hành ({orders.length + assignedShippedOrders.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => handleTabChange('history')}
            className={`inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-black transition-all cursor-pointer ${
              activeTab === 'history'
                ? 'bg-emerald-600 text-white shadow-md'
                : 'text-slate-300 hover:bg-slate-700/60'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Lịch Sử Đã Giao</span>
          </button>
        </div>

        {activeTab === 'history' ? (
          <LogisticsOrderHistoryList
            orders={historyOrders}
            loading={loadingHistory}
            error={historyError}
            statusFilter={historyStatusFilter}
            onStatusFilterChange={handleHistoryStatusFilterChange}
            statusOptions={SHIPPER_HISTORY_STATUS_OPTIONS}
            page={historyPage}
            totalPages={historyTotalPages}
            onPageChange={setHistoryPage}
            onRefetch={refetchHistory}
            onSelectOrder={handleOpenHistoryDetailModal}
            formatCurrency={formatCurrency}
            formatDate={formatDate}
            variant="dark"
            accent="emerald"
          />
        ) : (
          <>
            {/* Banner tổng quan công việc Shipper */}
            <div className="bg-slate-800 p-4 rounded-2xl border border-slate-700 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-3 h-3 rounded-full ${
                    orders.length > 0 ? 'bg-emerald-500 animate-ping' : 'bg-cyan-400'
                  }`}
                />
                <span className="font-bold text-xs text-slate-200">
                  Đang giao: <strong className="text-emerald-400">{orders.length} đơn</strong> • Chờ xuất bến:{' '}
                  <strong className="text-cyan-400">{assignedShippedOrders.length} đơn</strong>
                </span>
              </div>
              <span className="text-[10px] font-mono bg-slate-700 text-slate-300 px-2 py-1 rounded-lg w-fit">
                REAL-TIME BACKEND SYNC (60 KM/H)
              </span>
            </div>

            {loading ? (
              <div className="py-20 text-center space-y-3">
                <div className="w-8 h-8 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto" />
                <p className="font-bold text-slate-400 text-xs">
                  Đang tải danh sách đơn giao của Shipper...
                </p>
              </div>
            ) : orders.length === 0 && assignedShippedOrders.length === 0 ? (
              <div className="py-16 text-center space-y-3 bg-slate-800/60 rounded-2xl border border-slate-700 p-8">
                <ShieldCheck className="w-12 h-12 mx-auto text-emerald-400" />
                <h3 className="font-black text-slate-200 text-base">
                  Tất cả đơn hàng đã giao hoàn tất!
                </h3>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  Chưa có đơn hàng nào được bàn giao cho bạn. Hãy phân công tài xế từ{' '}
                  <strong>Portal 2: GHN Transit (`/demo/carrier-logistics`)</strong> để nhận chuyến mới!
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {/* KHU VỰC 1: Các đơn 'shipped' được gán — gom nhóm theo Tỉnh/Thành phố để bấm Xuất bến 1 lượt */}
                {shippedProvinceGroups.length > 0 && (
                  <section className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xs font-black uppercase tracking-wider text-cyan-300 flex items-center gap-2">
                        <Package className="w-4 h-4 text-cyan-400" />
                        <span>
                          Chuyến Hàng Chờ Xuất Bến (Gom Theo Tỉnh/Thành Phố)
                        </span>
                      </h2>
                    </div>

                    {orders.length > 0 && (
                      <div className="p-3 rounded-xl bg-amber-950/50 border border-amber-700/70 text-[11px] text-amber-200 flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                        <span>
                          Bạn hiện đang có <strong>{orders.length} đơn</strong> đang giao trên đường. Vui lòng hoàn tất giao các đơn đang đi bên dưới trước khi xuất bến chuyến mới.
                        </span>
                      </div>
                    )}

                    <div className="space-y-4">
                      {shippedProvinceGroups.map((group) => {
                        const isDispatching = batchStartingKey === group.provinceKey;
                        const isBlockedByActiveTrip = orders.length > 0;
                        const orderIds = group.orders.map((o) => o.id);

                        return (
                          <div
                            key={group.provinceKey}
                            className="bg-slate-800/95 rounded-2xl border border-cyan-800/70 p-4 sm:p-5 space-y-4 shadow-md"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-700/80 pb-3">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="px-2.5 py-0.5 rounded-full bg-cyan-950 text-cyan-300 border border-cyan-700/80 text-[11px] font-black">
                                    Tuyến: {group.provinceLabel}
                                  </span>
                                  <span className="text-xs font-extrabold text-slate-200">
                                    {group.orders.length} đơn hàng chờ giao
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-400">
                                  Tổng giá trị chuyến:{' '}
                                  <strong className="text-emerald-400">
                                    {formatCurrency(group.totalAmount)}
                                  </strong>
                                </p>
                              </div>

                              <button
                                type="button"
                                disabled={isBlockedByActiveTrip || isDispatching}
                                onClick={() =>
                                  handleBatchStartDelivery(
                                    group.provinceKey,
                                    orderIds,
                                    group.provinceLabel
                                  )
                                }
                                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-black text-xs shadow-lg transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
                              >
                                <Navigation className="w-4 h-4" />
                                <span>
                                  {isDispatching
                                    ? 'Đang Xuất Bến...'
                                    : `Bắt Đầu Đi Giao Chuyến Này (${group.orders.length} đơn)`}
                                </span>
                              </button>
                            </div>

                            <div className="space-y-2">
                              {group.orders.map((ord) => (
                                <div
                                  key={ord.id}
                                  className="bg-slate-900/70 border border-slate-700/70 rounded-xl px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                                >
                                  <div className="space-y-0.5">
                                    <div className="flex items-center gap-2">
                                      <span className="font-mono font-black text-cyan-300">
                                        #{ord.orderCode}
                                      </span>
                                      <span className="font-mono text-[10px] text-slate-400">
                                        ({ord.trackingCode || 'GHN-SHIPPED'})
                                      </span>
                                    </div>
                                    <p className="text-slate-200 font-bold">
                                      {ord.shippingAddress?.fullName || ord.customerName} •{' '}
                                      <span className="font-normal text-slate-400">
                                        {ord.shippingAddress?.phone || ord.customerPhone || '---'}
                                      </span>
                                    </p>
                                    <p className="text-[11px] text-slate-400 flex items-start gap-1">
                                      <MapPin className="w-3 h-3 text-orange-400 shrink-0 mt-0.5" />
                                      <span>
                                        {ord.shippingAddress?.address}, {ord.shippingAddress?.city}
                                      </span>
                                    </p>
                                  </div>

                                  <div className="sm:text-right shrink-0">
                                    <span className="text-[10px] uppercase font-bold text-slate-400 block">
                                      {ord.paymentMethod}
                                    </span>
                                    <span className="font-black text-emerald-400">
                                      {formatCurrency(ord.finalAmount)}
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* KHU VỰC 2: Các đơn 'shipping' đang trên đường giao — xác nhận giao thành công từng đơn */}
                {orders.length > 0 && (
                  <section className="space-y-4">
                    <h2 className="text-xs font-black uppercase tracking-wider text-emerald-400 flex items-center gap-2">
                      <Truck className="w-4 h-4" />
                      <span>Đơn Hàng Đang Giao Trên Đường ({orders.length} đơn)</span>
                    </h2>

                    <div className="space-y-6">
                      {orders.map((order) => {
                        const currentProgress = getOrderProgress(order);

              return (
                <div
                  key={order.id}
                  className="bg-slate-800 rounded-2xl border border-slate-700 p-5 space-y-4 shadow-md hover:border-slate-600 transition-all"
                >
                  {/* Header */}
                  <div className="flex items-center justify-between border-b border-slate-700/80 pb-3">
                    <div>
                      <span className="font-mono text-xs font-black text-emerald-400 uppercase tracking-wide">
                        Mã Đơn: #{order.orderCode}
                      </span>
                      <span className="block text-[10px] text-slate-400">
                        Thời gian nhận: {formatDate(order.createdAt)}
                      </span>
                      {(order.assignedShipper?.name || order.shipperName) && (
                        <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded bg-emerald-950/70 text-emerald-300 border border-emerald-800/70 text-[10px] font-bold">
                          <Truck className="w-3 h-3" />
                          Tài xế: {order.assignedShipper?.name || order.shipperName}
                          {(order.assignedShipper?.phoneNumber || order.shipperPhone)
                            ? ` (${order.assignedShipper?.phoneNumber || order.shipperPhone})`
                            : ''}
                        </span>
                      )}
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-cyan-950 text-cyan-400 border border-cyan-800/80 font-mono text-[11px] font-bold">
                      Vận đơn: {order.trackingCode || 'GHN-SHIPPED'}
                    </span>
                  </div>

                  {/* Recipient Details */}
                  <div className="space-y-2 bg-slate-900/60 p-3.5 rounded-xl border border-slate-700/50">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-white text-sm">
                        {order.shippingAddress?.fullName || order.customerName}
                      </span>
                      <a
                        href={`tel:${order.shippingAddress?.phone || order.customerPhone}`}
                        className="inline-flex items-center gap-1 text-xs font-extrabold text-emerald-400 bg-emerald-950/60 px-2.5 py-1 rounded-lg border border-emerald-800"
                      >
                        <Phone className="w-3 h-3" />
                        <span>{order.shippingAddress?.phone || order.customerPhone || 'Gọi ĐT'}</span>
                      </a>
                    </div>

                    <p className="text-xs text-slate-300 flex items-start gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-orange-400 shrink-0 mt-0.5" />
                      <span>
                        {order.shippingAddress?.address}, {order.shippingAddress?.city}
                      </span>
                    </p>
                  </div>

                  {/* Live Progress Banner Box */}
                  <div className="bg-slate-900 p-3.5 rounded-xl border border-slate-700/80 flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-300 flex items-center gap-2">
                      <Truck className="w-4 h-4 text-emerald-400 animate-pulse" />
                      Xe đang di chuyển (Tự động 60km/h):
                    </span>
                    <span className="font-mono text-emerald-400 font-black text-sm bg-emerald-950/80 px-2.5 py-1 rounded-lg border border-emerald-800/80">
                      {currentProgress}% Tiến trình
                    </span>
                  </div>

                  {/* Interactive Map View for Shipper */}
                  <LogisticsMapWrapper
                    orderId={order.id}
                    orderCode={order.orderCode}
                    originLat={STORE_LOCATION_CONSTANTS.STORE_GPS_LATITUDE}
                    originLng={STORE_LOCATION_CONSTANTS.STORE_GPS_LONGITUDE}
                    originName={STORE_LOCATION_CONSTANTS.STORE_NAME}
                    originAddress={STORE_LOCATION_CONSTANTS.STORE_ADDRESS}
                    destLat={order.gpsLatitude}
                    destLng={order.gpsLongitude}
                    destName={order.shippingAddress?.fullName || order.customerName}
                    destAddress={`${order.shippingAddress?.address || ''}, ${
                      order.shippingAddress?.city || ''
                    }`}
                    orderStatus="shipping"
                    progressPercentage={currentProgress}
                    trackingCode={order.trackingCode}
                    height="280px"
                  />

                  {/* Payment Breakdown & Final Action Button */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-700">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-bold block">
                        Số tiền COD cần thu:
                      </span>
                      <span className="text-lg font-black text-emerald-400">
                        {formatCurrency(order.finalAmount)}
                      </span>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <button
                        type="button"
                        disabled={updatingId === order.id}
                        onClick={() => handleOpenIncidentModal(order)}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-amber-950/70 hover:bg-amber-900/80 border border-amber-700/80 text-amber-300 font-bold text-xs transition-all cursor-pointer disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Báo Sự Cố / Trả Về Trạm</span>
                      </button>

                      <button
                        type="button"
                        disabled={updatingId === order.id}
                        onClick={() =>
                          handleUpdateStatus(
                            order.id,
                            'delivered',
                            'Shipper GHN đã giao hàng thành công cho người nhận và thu tiền COD'
                          )
                        }
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs shadow-lg transition-all cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          {updatingId === order.id
                            ? 'Đang Cập Nhật...'
                            : 'Xác Nhận Giao Hàng Thành Công (Đã Thu COD)'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
                    </div>
                  </section>
                )}
              </div>
            )}
          </>
        )}
      </main>

      {/* Modal xem chi tiết đơn hàng trong lịch sử (không hiển thị map GPS) */}
      <LogisticsOrderHistoryDetailModal
        order={selectedHistoryOrder}
        onClose={handleCloseHistoryDetailModal}
        formatCurrency={formatCurrency}
        formatDate={formatDate}
        variant="dark"
      />

      {/* Modal báo sự cố dọc đường / bàn giao đơn về trạm điều phối */}
      {orderToReportIncident && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-slate-800 border border-slate-700 text-slate-100 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700 bg-amber-950/40">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-5 h-5 text-amber-400" />
                <div>
                  <h3 className="text-sm font-black uppercase tracking-tight text-white">
                    Báo Sự Cố &amp; Trả Đơn Về Trạm
                  </h3>
                  <p className="text-[11px] text-amber-200/80">
                    Đơn #{orderToReportIncident.orderCode} • Trả về trạng thái chờ điều phối
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseIncidentModal}
                disabled={updatingId === orderToReportIncident.id}
                aria-label="Đóng modal sự cố"
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-700 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-700 text-slate-300 space-y-1">
                <p>
                  <strong className="text-white">Điểm giao:</strong>{' '}
                  {orderToReportIncident.shippingAddress?.address},{' '}
                  {orderToReportIncident.shippingAddress?.city}
                </p>
                <p className="text-[11px] text-slate-400">
                  Sau khi xác nhận, đơn sẽ quay về <strong>Portal 2</strong> ở trạng thái <code>shipped</code> (gỡ tài xế cũ) để trạm phân công xe/tài xế khác đi giao tiếp.
                </p>
              </div>

              <div className="space-y-2">
                <span className="block text-[11px] font-bold uppercase text-slate-300">
                  Chọn nhanh nguyên nhân sự cố:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_INCIDENT_REASONS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleIncidentReasonChange(preset)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-all cursor-pointer ${
                        incidentReason === preset
                          ? 'bg-amber-600 border-amber-500 text-white'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-amber-500/60'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold uppercase text-slate-300">
                  Chi tiết lý do sự cố <span className="text-rose-400">*</span>
                </label>
                <textarea
                  rows={3}
                  value={incidentReason}
                  onChange={(e) => handleIncidentReasonChange(e.target.value)}
                  placeholder="Nhập chi tiết tình trạng sự cố (hỏng xe, đổi phương tiện, sự cố dọc đường...)"
                  className="w-full p-3 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 placeholder-slate-500 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500"
                />
                {incidentError && (
                  <p className="text-[11px] font-bold text-rose-400 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{incidentError}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-700 bg-slate-900/50 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={handleCloseIncidentModal}
                disabled={updatingId === orderToReportIncident.id}
                className="px-4 py-2 rounded-xl border border-slate-600 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmReturnToStation}
                disabled={updatingId === orderToReportIncident.id}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-xs shadow-md transition-all cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>
                  {updatingId === orderToReportIncident.id
                    ? 'Đang Bàn Giao...'
                    : 'Xác Nhận Trả Đơn Về Trạm'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
