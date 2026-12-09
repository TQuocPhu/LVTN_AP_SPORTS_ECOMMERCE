'use client';

import React from 'react';
import Link from 'next/link';
import {
  TicketPercent,
  Calendar,
  RefreshCw,
  ShieldAlert,
  Filter,
  RotateCcw,
  Percent,
  Coins,
  ShoppingBag,
  Tag,
  Layers,
  TrendingUp,
  ArrowUpRight,
  MousePointerClick,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  useVoucherReportsPage,
  TOP_VOUCHER_LIMIT_OPTIONS,
  VOUCHER_SCOPE_FILTER_OPTIONS,
  VOUCHER_TYPE_FILTER_OPTIONS,
} from '@/hooks/useVoucherReportsPage';
import { TIME_RANGE_OPTIONS } from '@/hooks/useAdminReports';
import { VietnameseDateInput } from '@/components/common/VietnameseDateInput';
import { AdminChartDrilldownModal } from '@/components/admin/report/AdminChartDrilldownModal';
import { AdminExportExcelButton } from '@/components/admin/common/AdminExportExcelButton';

/**
 * Giao diện Thống Kê Khuyến Mãi & Mã Giảm Giá (/admin/vouchers/reports) thuộc cụm Bán Hàng & Sản Phẩm.
 * Giao diện sáng cố định chuẩn Admin, tuyệt đối không chứa useState/useEffect hay logic nghiệp vụ trong Component.
 */
export function AdminVoucherReportsContentUI() {
  const {
    user,
    authLoading,
    hasAccess,
    timeRange,
    startDate,
    endDate,
    typeFilter,
    scopeFilter,
    topLimit,
    hasActiveFilters,
    loading,
    isExporting,
    reportData,
    kpiSummary,
    typeBreakdownItems,
    scopeBreakdownItems,
    dailyChartBars,
    hoveredBar,
    hoveredBarIndex,
    setHoveredBarIndex,
    paginatedTopVoucherRows,
    tablePagination,
    handlePresetChange,
    handleCustomDateChange,
    handleTypeFilterChange,
    handleScopeFilterChange,
    handleTopLimitChange,
    handlePrevTablePage,
    handleNextTablePage,
    handleResetFilters,
    handleRefresh,
    handleExportExcel,
    handleSelectTopVoucher,
    handleSelectTypeGroup,
    handleSelectScopeGroup,
    handleSelectDailyPoint,
    drilldown,
  } = useVoucherReportsPage();

  if (authLoading) {
    return (
      <div className="py-24 text-center text-slate-400 space-y-3">
        <div className="w-7 h-7 border-2 border-amber-500 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-xs font-semibold">Đang kiểm tra phân quyền thống kê khuyến mãi...</p>
      </div>
    );
  }

  if (!hasAccess) {
    return (
      <div className="py-20 text-center bg-white rounded-2xl border border-slate-200 shadow-xs max-w-xl mx-auto my-12 p-8 space-y-4">
        <div className="w-14 h-14 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto border border-rose-100">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <div>
          <h2 className="text-xl font-black text-slate-900">Quyền Truy Cập Bị Từ Chối</h2>
          <p className="text-slate-500 text-sm mt-1">
            Trang Thống Kê Khuyến Mãi chỉ dành cho Quản trị viên (ADMIN) hoặc tài khoản được cấp quyền{' '}
            <span className="font-bold text-slate-800">MANAGE_VOUCHERS</span>. Tài khoản vai trò{' '}
            <span className="font-bold text-slate-800">{user?.roleName}</span> hiện chưa có quyền xem mục này.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Header Trang Thống Kê Voucher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 bg-amber-500/10 text-amber-600 rounded-xl border border-amber-200/70">
              <TicketPercent className="w-6 h-6" />
            </div>
            <h1 className="text-2xl font-black tracking-tight text-slate-900">
              Thống Kê Khuyến Mãi &amp; Mã Giảm Giá
            </h1>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Hiệu quả sử dụng mã, mức giảm giá và đối soát đơn hàng chi tiết.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto">
          <Link
            href="/admin/vouchers"
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 hover:bg-amber-100 text-xs font-bold transition-colors"
          >
            <Tag className="w-3.5 h-3.5" />
            <span>Quản Lý Mã</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>

          <AdminExportExcelButton
            onClick={handleExportExcel}
            isExporting={isExporting}
            disabled={loading || !reportData}
          />

          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-amber-500' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* Thanh Bộ Lọc Kỳ Thống Kê + Loại Mã + Phạm Vi Áp Dụng */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-black uppercase text-slate-400 mr-1 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-amber-500" />
              Kỳ Thống Kê:
            </span>
            {TIME_RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => handlePresetChange(opt.value)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  timeRange === opt.value
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {timeRange === 'CUSTOM' && (
            <div className="flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200 text-xs self-start lg:self-auto">
              <span className="text-slate-400 font-medium">Từ:</span>
              <VietnameseDateInput
                value={startDate}
                onChange={(val) => handleCustomDateChange(val, endDate)}
                themeVariant="admin"
                sizeVariant="bare"
              />
              <span className="text-slate-400 font-medium">Đến:</span>
              <VietnameseDateInput
                value={endDate}
                min={startDate || undefined}
                onChange={(val) => handleCustomDateChange(startDate, val)}
                themeVariant="admin"
                sizeVariant="bare"
              />
            </div>
          )}
        </div>

        {/* Hàng lọc chi tiết theo Loại voucher & Phạm vi áp dụng */}
        <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-100">
          <div className="flex items-center gap-1.5 text-[11px] font-black uppercase text-slate-400">
            <Filter className="w-3.5 h-3.5 text-amber-500" />
            <span>Bộ Lọc Voucher:</span>
          </div>

          <select
            value={typeFilter}
            onChange={(e) => handleTypeFilterChange(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer"
          >
            {VOUCHER_TYPE_FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            value={scopeFilter}
            onChange={(e) => handleScopeFilterChange(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer"
          >
            {VOUCHER_SCOPE_FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Đặt lại</span>
            </button>
          )}
        </div>
      </div>

      {/* 4 Thẻ KPI Tổng Quan */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* KPI 1: Lượt dùng & Tỷ lệ dùng mã */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Đơn Áp Dụng Voucher
              </p>
              <p className="text-2xl font-black text-slate-900 mt-1.5">
                {loading ? '...' : kpiSummary.totalOrdersUsingVoucher.toLocaleString('vi-VN')}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600 border border-amber-100">
              <TicketPercent className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">
              Trên <strong className="text-slate-700">{kpiSummary.totalValidOrdersInPeriod}</strong> đơn hợp lệ
            </span>
            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 font-bold border border-amber-200">
              {kpiSummary.voucherUsageRateText}
            </span>
          </div>
        </div>

        {/* KPI 2: Tổng tiền đã giảm */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Tổng Tiền Đã Giảm
              </p>
              <p className="text-2xl font-black text-rose-600 mt-1.5">
                {loading ? '...' : kpiSummary.formattedTotalDiscount}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-rose-50 text-rose-600 border border-rose-100">
              <Coins className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Mức giảm TB / đơn dùng mã:</span>
            <strong className="text-slate-800">{kpiSummary.formattedAvgDiscount}</strong>
          </div>
        </div>

        {/* KPI 3: Doanh thu từ đơn có mã */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Doanh Thu Đơn Có Mã
              </p>
              <p className="text-2xl font-black text-emerald-700 mt-1.5">
                {loading ? '...' : kpiSummary.formattedOrderRevenue}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100">
              <ShoppingBag className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Tổng thực thu sau khi trừ khuyến mãi</span>
          </div>
        </div>

        {/* KPI 4: Cấu hình mã hệ thống */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Mã Đang Khả Dụng
              </p>
              <p className="text-2xl font-black text-slate-900 mt-1.5">
                {loading ? '...' : kpiSummary.activeVouchersCount}{' '}
                <span className="text-sm font-semibold text-slate-400">
                  / {kpiSummary.totalConfiguredVouchersCount} mã
                </span>
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100">
              <Percent className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Đã chạm giới hạn lượt:</span>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold">
              {kpiSummary.usageLimitReachedCount} mã
            </span>
          </div>
        </div>
      </div>

      {/* Hàng 2 Cột: Phân Bổ Theo Phạm Vi Áp Dụng & Theo Loại Voucher */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Phân bổ Phạm vi áp dụng (ALL vs FREESHIP) */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-orange-50 text-orange-600">
                <Layers className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-black text-slate-900">
                  Lượt Dùng Theo Phạm Vi (ALL vs FREESHIP)
                </h2>
                <p className="text-[11px] text-slate-500">
                  Nhấp vào từng nhóm để xem đơn hàng sử dụng phạm vi tương ứng
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {scopeBreakdownItems.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">Chưa có dữ liệu trong kỳ.</p>
            ) : (
              scopeBreakdownItems.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleSelectScopeGroup(item)}
                  className="w-full text-left p-3.5 rounded-xl border border-slate-100 bg-slate-50/60 hover:bg-slate-100/80 hover:border-slate-300 transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <span className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold border ${item.badgeClass}`}>
                        {item.label}
                      </span>
                      <MousePointerClick className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-600 transition-colors" />
                    </div>
                    <div className="text-xs font-bold text-slate-900">
                      {item.usageCount} lượt{' '}
                      <span className="text-slate-400 font-semibold">({item.percentage.toFixed(1)}%)</span>
                    </div>
                  </div>
                  <div className="w-full h-2.5 bg-slate-200/70 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${item.barColorClass}`}
                      style={{ width: `${item.barWidthPercent}%` }}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      Đã giảm: <strong className="text-rose-600">{item.formattedDiscount}</strong>
                    </span>
                    <span>
                      Doanh thu đơn: <strong className="text-slate-700">{item.formattedRevenue}</strong>
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Phân bổ theo Loại Voucher */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
                <Tag className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-black text-slate-900">
                  Lượt Dùng Theo Hình Thức Giảm Giá
                </h2>
                <p className="text-[11px] text-slate-500">
                  So sánh hiệu quả giữa Giảm tiền cố định, Giảm % và Freeship
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {typeBreakdownItems.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">Chưa có dữ liệu trong kỳ.</p>
            ) : (
              typeBreakdownItems.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleSelectTypeGroup(item)}
                  className="w-full text-left p-3.5 rounded-xl border border-slate-100 bg-slate-50/60 hover:bg-slate-100/80 hover:border-slate-300 transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <span className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold border ${item.badgeClass}`}>
                        {item.label}
                      </span>
                      <MousePointerClick className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-600 transition-colors" />
                    </div>
                    <div className="text-xs font-bold text-slate-900">
                      {item.usageCount} lượt{' '}
                      <span className="text-slate-400 font-semibold">({item.percentage.toFixed(1)}%)</span>
                    </div>
                  </div>
                  <div className="w-full h-2.5 bg-slate-200/70 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${item.barColorClass}`}
                      style={{ width: `${item.barWidthPercent}%` }}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      Đã giảm: <strong className="text-rose-600">{item.formattedDiscount}</strong>
                    </span>
                    <span>
                      Doanh thu đơn: <strong className="text-slate-700">{item.formattedRevenue}</strong>
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Biểu Đồ Diễn Biến Lượt Dùng Theo Ngày */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-amber-50 text-amber-600">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-black text-slate-900">
                Xu Hướng Áp Dụng Mã Theo Ngày
              </h2>
              <p className="text-[11px] text-slate-500">
                Rê chuột vào cột để xem chi tiết tiền giảm hoặc bấm vào cột ngày để xem đơn hàng ngày đó
              </p>
            </div>
          </div>

          {hoveredBar && (
            <div className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs flex items-center gap-3 self-start sm:self-auto">
              <span className="font-bold text-amber-300">{hoveredBar.label}</span>
              <span>{hoveredBar.usageCount} lượt</span>
              <span>Giảm: {hoveredBar.formattedDiscount}</span>
            </div>
          )}
        </div>

        {dailyChartBars.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
            Không có đơn hàng sử dụng mã giảm giá trong khoảng thời gian đã chọn.
          </div>
        ) : (
          <div className="overflow-x-auto pb-2">
            <div className="min-w-[520px] h-48 flex items-end gap-2 pt-6 px-2 border-b border-slate-200">
              {dailyChartBars.map((bar, idx) => (
                <button
                  key={bar.date}
                  type="button"
                  onMouseEnter={() => setHoveredBarIndex(idx)}
                  onMouseLeave={() => setHoveredBarIndex(null)}
                  onClick={() => handleSelectDailyPoint(bar)}
                  className="flex-1 min-w-[28px] h-full flex flex-col items-center justify-end gap-1.5 group cursor-pointer"
                  title={`${bar.label}: ${bar.usageCount} lượt — Giảm ${bar.formattedDiscount}`}
                >
                  <span className="text-[10px] font-bold text-slate-500 group-hover:text-amber-600 transition-colors">
                    {bar.usageCount}
                  </span>
                  <div
                    className={`w-full max-w-[34px] rounded-t-lg transition-all duration-300 ${
                      hoveredBarIndex === idx
                        ? 'bg-amber-600 shadow-sm'
                        : 'bg-amber-400/90 group-hover:bg-amber-500'
                    }`}
                    style={{ height: `${bar.heightPercent}%` }}
                  />
                  <span className="text-[10px] font-medium text-slate-500 group-hover:text-slate-900 truncate max-w-full pb-1">
                    {bar.label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bảng Xếp Hạng Mã Giảm Giá Dùng Nhiều Nhất */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50/70">
          <div>
            <h2 className="text-base font-black text-slate-900">
              Bảng Xếp Hạng Mã Giảm Giá Trong Kỳ
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Xếp hạng theo lượt sử dụng hợp lệ. Nhấp vào từng dòng để xem đơn hàng đối soát.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
            {/* Bộ lọc Top 5 / Top 10 / Tất cả */}
            <div className="inline-flex items-center p-1 rounded-xl bg-white border border-slate-200 shadow-2xs">
              {TOP_VOUCHER_LIMIT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleTopLimitChange(opt.value)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    topLimit === opt.value
                      ? 'bg-amber-500 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <span className="px-3 py-1.5 rounded-full bg-slate-900 text-white text-xs font-bold whitespace-nowrap">
              {tablePagination.totalAllVouchers} mã phát sinh
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-black uppercase tracking-wider text-slate-500 whitespace-nowrap">
                <th className="py-3 px-4 text-center w-12">Top</th>
                <th className="py-3 px-4">Mã &amp; Tên Chương Trình</th>
                <th className="py-3 px-4">Loại &amp; Phạm Vi</th>
                <th className="py-3 px-4 text-right">Lượt Dùng</th>
                <th className="py-3 px-4 text-right">Hoàn Tất / Hủy</th>
                <th className="py-3 px-4 text-right">Tổng Đã Giảm</th>
                <th className="py-3 px-4 text-right">Doanh Thu Đơn</th>
                <th className="py-3 px-4 text-center">Giới Hạn</th>
                <th className="py-3 px-4 text-center">Trạng Thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    Đang tổng hợp số liệu thống kê voucher...
                  </td>
                </tr>
              ) : paginatedTopVoucherRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-14 text-center text-slate-400">
                    Chưa ghi nhận đơn hàng nào áp dụng mã giảm giá khớp bộ lọc trong kỳ này.
                  </td>
                </tr>
              ) : (
                paginatedTopVoucherRows.map((row) => (
                  <tr
                    key={row.couponId}
                    onClick={() => handleSelectTopVoucher(row)}
                    className="hover:bg-amber-50/50 transition-colors cursor-pointer group"
                  >
                    <td className="py-3.5 px-4 text-center whitespace-nowrap">
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-[11px] font-black ${
                          row.rank <= 3
                            ? 'bg-amber-500 text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {row.rank}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2 whitespace-nowrap">
                        <span className="font-mono font-black text-slate-900 bg-slate-100 px-2 py-0.5 rounded border border-slate-200 group-hover:border-amber-300">
                          {row.code}
                        </span>
                        <span className="text-[11px] font-semibold text-amber-700">{row.ruleText}</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1 line-clamp-1">{row.name}</p>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border whitespace-nowrap ${row.typeBadgeClass}`}>
                          {row.typeLabel}
                        </span>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border whitespace-nowrap ${row.scopeBadgeClass}`}>
                          {row.scopeLabel}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <span className="font-black text-slate-900 text-sm">{row.usageCount}</span>
                      <div className="text-[10px] text-slate-400 font-semibold">
                        {row.usagePercentage.toFixed(1)}%
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <span className="font-bold text-emerald-700">{row.completedCount}</span>
                      <span className="text-slate-300 mx-1">/</span>
                      <span className="font-semibold text-rose-500">{row.cancelledOrReturnedCount}</span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <span className="font-black text-rose-600">{row.formattedDiscountGranted}</span>
                      <div className="text-[10px] text-slate-400">
                        TB: {row.formattedAvgDiscount}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-bold text-slate-800 whitespace-nowrap">
                      {row.formattedOrderRevenue}
                    </td>
                    <td className="py-3.5 px-4 text-center font-mono text-[11px] text-slate-600 font-semibold whitespace-nowrap">
                      {row.limitProgressText}
                    </td>
                    <td className="py-3.5 px-4 text-center whitespace-nowrap">
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold border whitespace-nowrap ${row.statusBadgeClass}`}>
                        {row.statusLabel}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Phân Trang Bảng Xếp Hạng */}
        {!loading && tablePagination.totalFilteredVouchers > 0 && (
          <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-slate-500 font-medium">
              {tablePagination.summaryText} • {tablePagination.pageIndicatorText}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrevTablePage}
                disabled={!tablePagination.canPrev}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 font-semibold hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Trước</span>
              </button>
              <button
                type="button"
                onClick={handleNextTablePage}
                disabled={!tablePagination.canNext}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 font-semibold hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <span>Sau</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modal Đối Soát Chi Tiết Đơn Hàng Khi Click Vào Mã / Nhóm / Ngày */}
      <AdminChartDrilldownModal
        isOpen={drilldown.isOpen}
        loading={drilldown.loading}
        isExporting={drilldown.isExporting}
        activeRequest={drilldown.activeRequest}
        page={drilldown.page}
        totalElements={drilldown.totalElements}
        totalPages={drilldown.totalPages}
        orders={drilldown.orders}
        orderSummary={drilldown.orderSummary}
        stocks={drilldown.stocks}
        transactions={drilldown.transactions}
        onPageChange={drilldown.handlePageChange}
        onExportExcel={drilldown.handleExportDrilldownExcel}
        onClose={drilldown.closeDrilldown}
      />
    </div>
  );
}
