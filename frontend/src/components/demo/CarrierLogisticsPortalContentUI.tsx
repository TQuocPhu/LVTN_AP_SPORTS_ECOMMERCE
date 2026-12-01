"use client";

import React from "react";
import Link from "next/link";
import {
  Truck,
  PackageCheck,
  ArrowRight,
  MapPin,
  CheckCircle2,
  RefreshCw,
  Navigation,
  UserCheck,
  Phone,
  X,
  History,
  AlertTriangle,
  Route,
} from "lucide-react";
import { useDemoLogistics } from "@/hooks/useDemoLogistics";
import { LogisticsOrderHistoryList } from "./LogisticsOrderHistoryList";
import { LogisticsOrderHistoryDetailModal } from "./LogisticsOrderHistoryDetailModal";

const CARRIER_HISTORY_STATUS_OPTIONS = [
  { value: "ALL", label: "Tất Cả" },
  { value: "shipped", label: "Chờ Điều Xe (shipped)" },
  { value: "shipping", label: "Đang Vận Chuyển (shipping)" },
  { value: "delivered", label: "Đã Giao (delivered)" },
  { value: "completed", label: "Hoàn Thành (completed)" },
  { value: "returned", label: "Trả Hàng / Hoàn Hàng (returned)" },
];

export function CarrierLogisticsPortalContentUI() {
  const {
    orders,
    loading,
    updatingId,
    refetch,
    shippers,
    loadingShippers,
    orderToAssign,
    selectedShipperId,
    setSelectedShipperId,
    handleOpenAssignModal,
    handleCloseAssignModal,
    handleConfirmAssignAndShip,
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
  } = useDemoLogistics("shipped");

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 font-sans">
      {/* Portal Top Bar */}
      <header className="bg-gradient-to-r from-blue-700 via-indigo-700 to-blue-800 text-white px-6 py-4 shadow-md">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center font-black">
              <Truck className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-cyan-400 text-slate-950 font-black text-[10px] uppercase">
                  Portal 2 / LVTN Demo
                </span>
                <h1 className="text-lg font-black tracking-tight">
                  Trung Tâm Điều Hành Xe Tải Vận Chuyển GHN Transit Hub
                </h1>
              </div>
              <p className="text-xs text-blue-100">
                Điều phối đội xe tải phân loại & luân chuyển kiện hàng tới trạm
                Shipper
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={activeTab === "history" ? refetchHistory : refetch}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold transition-all cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Làm Mới
            </button>
            <Link
              href="/demo"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-blue-800 hover:bg-blue-50 font-black text-xs shadow-sm transition-all"
            >
              <span>Về Sảnh Chờ (Dashboard)</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Thanh chuyển tab điều phối hiện hành / lịch sử vận chuyển */}
        <div className="flex flex-wrap items-center gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs w-fit">
          <button
            type="button"
            onClick={() => handleTabChange("active")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
              activeTab === "active"
                ? "bg-blue-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Truck className="w-4 h-4" />
            <span>Kiện Hàng Chờ Xuất Bến ({orders.length})</span>
          </button>
          <button
            type="button"
            onClick={() => handleTabChange("history")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
              activeTab === "history"
                ? "bg-blue-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <History className="w-4 h-4" />
            <span>Lịch Sử Điều Phối &amp; Vận Chuyển</span>
          </button>
        </div>

        {activeTab === "history" ? (
          <LogisticsOrderHistoryList
            orders={historyOrders}
            loading={loadingHistory}
            error={historyError}
            statusFilter={historyStatusFilter}
            onStatusFilterChange={handleHistoryStatusFilterChange}
            statusOptions={CARRIER_HISTORY_STATUS_OPTIONS}
            page={historyPage}
            totalPages={historyTotalPages}
            onPageChange={setHistoryPage}
            onRefetch={refetchHistory}
            onSelectOrder={handleOpenHistoryDetailModal}
            formatCurrency={formatCurrency}
            formatDate={formatDate}
            variant="light"
            accent="blue"
          />
        ) : (
          <>
            {/* Portal Banner Notice */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="font-black text-slate-900 text-sm flex items-center gap-2">
              <Truck className="w-4 h-4 text-blue-600" />
              <span>Danh Sách Kiện Hàng Đã Bàn Giao Cho GHN (`shipped`)</span>
            </h3>
            <p className="text-xs text-slate-500">
              Điều phối viên bấm <strong>&quot;Phân Công Tài Xế&quot;</strong> để gán Shipper (có thể gom nhiều đơn cùng Tỉnh/Thành phố cho 1 tài xế). Đơn giữ nguyên trạng thái <strong>`shipped`</strong> để Shipper tự bấm xuất bến 1 lượt trên Portal 3.
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-blue-100 text-blue-700 font-extrabold text-xs shrink-0">
            {orders.length} Kiện Hàng Tại Trung Tâm
          </span>
        </div>

        {/* Orders Table */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {loading ? (
            <div className="py-20 text-center space-y-3">
              <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="font-bold text-slate-500 text-xs">
                Đang nạp danh sách kiện hàng tại Trung Tâm Điều Hành Xe Tải
                GHN...
              </p>
            </div>
          ) : orders.length === 0 ? (
            <div className="py-16 text-center space-y-3 text-slate-400">
              <Truck className="w-12 h-12 mx-auto text-slate-300" />
              <p className="font-bold text-sm">
                Hiện không có kiện hàng nào đang chờ điều phối
              </p>
              <p className="text-xs text-slate-500">
                Hãy tiếp nhận đơn từ{" "}
                <strong>Portal 1: Bưu Cục GHN (`/demo/ghn-station`)</strong> để
                chuyển đơn sang trạng thái `shipped`.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-black uppercase text-slate-500">
                    <th className="py-3 px-4">Mã Đơn &amp; Vận Đơn</th>
                    <th className="py-3 px-4">Địa Chỉ Nhận Hàng</th>
                    <th className="py-3 px-4">Tài Xế Phụ Trách</th>
                    <th className="py-3 px-4 text-right">Giá Trị Kiện Hàng</th>
                    <th className="py-3 px-4 text-center">
                      Thao Tác Điều Hành Logistics
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {orders.map((order) => {
                    const assignedName = order.assignedShipper?.name || order.shipperName;
                    const assignedPhone = order.assignedShipper?.phoneNumber || order.shipperPhone;

                    return (
                    <tr key={order.id} className="hover:bg-slate-50">
                      <td className="py-4 px-4">
                        <span className="font-mono font-black text-slate-900 block">
                          #{order.orderCode}
                        </span>
                        <span className="font-mono text-cyan-700 bg-cyan-50 px-2 py-0.5 rounded border border-cyan-200 font-bold text-[10px] inline-block mt-1">
                          {order.trackingCode || "GHN-AUTO"}
                        </span>
                      </td>

                      <td className="py-4 px-4">
                        <p className="font-bold text-slate-900">
                          {order.customerName}
                        </p>
                        <p className="text-slate-500 text-[11px] line-clamp-1">
                          {order.shippingAddress?.address},{" "}
                          {order.shippingAddress?.city}
                        </p>
                        <div className="flex items-center gap-1 font-mono text-[10px] text-blue-600 mt-1">
                          <MapPin className="w-3 h-3" />
                          <span>
                            {order.gpsLatitude
                              ? `${order.gpsLatitude.toFixed(4)}, ${order.gpsLongitude?.toFixed(4)}`
                              : "Chưa có GPS"}
                          </span>
                        </div>
                      </td>

                      <td className="py-4 px-4">
                        {assignedName ? (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-extrabold text-[11px]">
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>{assignedName}{assignedPhone ? ` (${assignedPhone})` : ""}</span>
                            </span>
                            <span className="block text-[10px] font-semibold text-slate-500">
                              Chờ Shipper xác nhận xuất bến
                            </span>
                          </div>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-bold text-[11px]">
                            Chưa phân công tài xế
                          </span>
                        )}
                      </td>

                      <td className="py-4 px-4 text-right font-black text-slate-900">
                        {formatCurrency(order.finalAmount)}
                      </td>

                      <td className="py-4 px-4 text-center">
                        <button
                          type="button"
                          disabled={updatingId === order.id}
                          onClick={() => handleOpenAssignModal(order)}
                          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white font-extrabold text-xs shadow-md transition-all cursor-pointer disabled:opacity-50 ${
                            assignedName
                              ? "bg-indigo-600 hover:bg-indigo-700"
                              : "bg-blue-600 hover:bg-blue-700"
                          }`}
                        >
                          <UserCheck className="w-4 h-4" />
                          <span>
                            {updatingId === order.id
                              ? "Đang Lưu..."
                              : assignedName
                              ? "Đổi Tài Xế"
                              : "Phân Công Tài Xế"}
                          </span>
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
          </>
        )}
      </main>

      {/* Modal xem chi tiết đơn hàng trong lịch sử (không hiển thị map GPS) */}
      <LogisticsOrderHistoryDetailModal
        order={selectedHistoryOrder}
        onClose={handleCloseHistoryDetailModal}
        formatCurrency={formatCurrency}
        formatDate={formatDate}
        variant="light"
      />

      {/* Modal Phân Công Tài Xế Giao Hàng (GHN_SHIPPER) */}
      {orderToAssign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 bg-gradient-to-r from-blue-700 to-indigo-700 text-white">
              <div className="flex items-center gap-2.5">
                <UserCheck className="w-5 h-5" />
                <div>
                  <h3 className="text-sm font-black tracking-tight">
                    Phân Công Tài Xế Giao Hàng
                  </h3>
                  <p className="text-[11px] text-blue-100">
                    Đơn #{orderToAssign.orderCode} •{" "}
                    {orderToAssign.customerName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseAssignModal}
                className="p-1.5 rounded-lg hover:bg-white/20 transition-colors cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                <p className="font-bold text-slate-800">
                  Địa chỉ giao:{" "}
                  <span className="font-normal text-slate-600">
                    {orderToAssign.shippingAddress?.address},{" "}
                    {orderToAssign.shippingAddress?.city}
                  </span>
                </p>
                <p className="font-bold text-slate-800">
                  Giá trị đơn:{" "}
                  <span className="text-blue-700">
                    {formatCurrency(orderToAssign.finalAmount)}
                  </span>
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-black uppercase tracking-wider text-slate-600">
                    Chọn Tài Xế Phụ Trách (GHN_SHIPPER)
                  </label>
                  <span className="text-[10px] text-slate-500 font-semibold flex items-center gap-1">
                    <Route className="w-3 h-3 text-blue-600" />
                    Chỉ ghép đơn cùng tỉnh/thành
                  </span>
                </div>

                {loadingShippers ? (
                  <div className="py-8 text-center text-xs text-slate-500">
                    Đang kiểm tra tuyến giao và danh sách tài xế...
                  </div>
                ) : shippers.length === 0 ? (
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 font-semibold">
                    Chưa có tài khoản tài xế (GHN_SHIPPER) đang hoạt động trong
                    hệ thống.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {shippers.every((s) => s.available === false) && (
                      <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-[11px] text-rose-700 font-bold flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                          Tất cả tài xế hiện đang chạy tuyến ở tỉnh/thành khác nên chưa thể nhận đơn này. Vui lòng đợi tài xế hoàn tất giao hàng hoặc bổ sung tài xế khác.
                        </span>
                      </div>
                    )}

                    <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
                      {shippers.map((shipper) => {
                        const isAvailable = shipper.available !== false;
                        const isSelected = isAvailable && selectedShipperId === shipper.id;
                        const routeStatus = shipper.routeStatus || "FREE";
                        const activeCount = shipper.activeShippingCount ?? 0;
                        const queuedCount = shipper.queuedShippedCount ?? 0;

                        return (
                          <button
                            key={shipper.id}
                            type="button"
                            disabled={!isAvailable}
                            onClick={() => isAvailable && setSelectedShipperId(shipper.id)}
                            className={`w-full text-left p-3 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                              !isAvailable
                                ? "border-slate-200 bg-slate-100/80 opacity-65 cursor-not-allowed"
                                : isSelected
                                ? "border-blue-600 bg-blue-50/80 ring-2 ring-blue-500/20 cursor-pointer"
                                : "border-slate-200 hover:border-blue-300 bg-white cursor-pointer"
                            }`}
                          >
                            <div className="space-y-1 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-xs font-black text-slate-900">
                                  {shipper.name}
                                </p>
                                {routeStatus === "FREE" ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    Đang rảnh (0 đơn)
                                  </span>
                                ) : routeStatus === "SAME_PROVINCE" ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-cyan-50 text-cyan-700 border border-cyan-200">
                                    Cùng tuyến tỉnh • Chờ gom {queuedCount} đơn
                                    {shipper.activeShippingCities?.length
                                      ? ` (${shipper.activeShippingCities.join(", ")})`
                                      : ""}
                                  </span>
                                ) : routeStatus === "BUSY_ON_ROUTE" ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-50 text-amber-800 border border-amber-300">
                                    Đang trên đường giao ({activeCount} đơn)
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-50 text-rose-700 border border-rose-200">
                                    Đang gom tỉnh khác ({queuedCount} đơn)
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                                <span className="inline-flex items-center gap-1">
                                  <Phone className="w-3 h-3 text-blue-600" />
                                  {shipper.phoneNumber || "Chưa có SĐT"}
                                </span>
                                {shipper.email && <span>{shipper.email}</span>}
                              </div>

                              {shipper.conflictReason && (
                                <p className="text-[11px] font-semibold text-rose-600 flex items-start gap-1 pt-0.5">
                                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                  <span>{shipper.conflictReason}</span>
                                </p>
                              )}
                            </div>

                            <span
                              className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                !isAvailable
                                  ? "border-slate-300 bg-slate-200"
                                  : isSelected
                                  ? "border-blue-600 bg-blue-600 text-white"
                                  : "border-slate-300"
                              }`}
                            >
                              {isSelected && (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={handleCloseAssignModal}
                disabled={updatingId === orderToAssign.id}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmAssignAndShip}
                disabled={
                  !selectedShipperId || updatingId === orderToAssign.id
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs shadow-md transition-all cursor-pointer disabled:opacity-50"
              >
                <UserCheck className="w-4 h-4" />
                <span>
                  {updatingId === orderToAssign.id
                    ? "Đang Phân Công..."
                    : "Xác Nhận Phân Công Tài Xế"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
