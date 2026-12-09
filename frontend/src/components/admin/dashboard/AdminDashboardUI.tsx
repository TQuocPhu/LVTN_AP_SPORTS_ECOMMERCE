'use client';

import React from 'react';
import { useAdminDashboard } from '@/hooks/useAdminDashboard';
import { DashboardHeader } from './DashboardHeader';
import { DashboardScorecards } from './DashboardScorecards';
import { DashboardBiCharts } from './DashboardBiCharts';
import { DashboardSystemAnalytics } from './DashboardSystemAnalytics';
import { DashboardAdvancedBI } from './DashboardAdvancedBI';
import { DashboardQuickWidgets } from './DashboardQuickWidgets';
import { AdminChartDrilldownModal } from '@/components/admin/report/AdminChartDrilldownModal';
import { AlertCircle } from 'lucide-react';

export function AdminDashboardUI() {
  const {
    user,
    roleName,
    isAdmin,
    isStaff,
    isWarehouse,
    data,
    loading,
    refreshing,
    error,
    handleRefresh,
    handleSelectKpiDay,
    handleSelectFunnelStep,
    handleSelectWeeklyBar,
    handleSelectCategorySlice,
    handleSelectWarehouseDayBar,
    handleSelectStaffStatusSlice,
    handleSelectFootballProduct,
    drilldown,
  } = useAdminDashboard();

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* 1. Header Bảng Điều Khiển */}
      <DashboardHeader
        userName={user?.name || user?.email}
        roleName={roleName}
        isAdmin={isAdmin}
        isStaff={isStaff}
        isWarehouse={isWarehouse}
        refreshing={refreshing}
        onRefresh={handleRefresh}
      />

      {/* Thông báo lỗi nếu có */}
      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 2. TẦNG 1: 4 SCORECARDS SINH TỬ THEO VAI TRÒ */}
      <DashboardScorecards
        isAdmin={isAdmin}
        isStaff={isStaff}
        isWarehouse={isWarehouse}
        adminData={data?.adminScorecards}
        staffData={data?.staffScorecards}
        warehouseData={data?.warehouseScorecards}
        loading={loading}
      />

      {/* 3. TẦNG 2: PHÂN TÍCH NGHIỆP VỤ BI (MỤC TIÊU KPI, PHỄU CHUYỂN ĐỔI, COHORT) */}
      <DashboardBiCharts
        isAdmin={isAdmin}
        isStaff={isStaff}
        isWarehouse={isWarehouse}
        kpiData={data?.kpiTargetTrend}
        funnelData={data?.salesFunnel}
        cohortData={data?.cohortRetention}
        loading={loading}
        onSelectKpiDay={handleSelectKpiDay}
        onSelectFunnelStep={handleSelectFunnelStep}
      />

      {/* 4. TẦNG THỐNG KÊ HỆ THỐNG: 2 BIỂU ĐỒ CỘT & TRÒN THEO CHIỀU NGANG CÓ HOVER & CLICK TƯƠNG TÁC */}
      <DashboardSystemAnalytics
        isAdmin={isAdmin}
        isStaff={isStaff}
        isWarehouse={isWarehouse}
        categoryShares={data?.categoryShares}
        revenueComparison={data?.revenueComparison}
        monthlyWeeklyRevenues={data?.monthlyWeeklyRevenues}
        warehouseActivityTrend={data?.warehouseActivityTrend}
        staffOrderStatusShare={data?.staffOrderStatusShare}
        loading={loading}
        onSelectWeeklyBar={handleSelectWeeklyBar}
        onSelectCategorySlice={handleSelectCategorySlice}
        onSelectWarehouseDayBar={handleSelectWarehouseDayBar}
        onSelectStaffStatusSlice={handleSelectStaffStatusSlice}
      />

      {/* 5. TẦNG 4: BI NÂNG CAO - THỐNG KÊ TOP 10 BÓNG ĐÁ & MA TRẬN TỒN KHO RUNOUT DAYS */}
      <DashboardAdvancedBI
        isAdmin={isAdmin}
        isStaff={isStaff}
        isWarehouse={isWarehouse}
        topFootballProducts={data?.topFootballProducts}
        inventoryRunoutMatrix={data?.inventoryRunoutMatrix}
        loading={loading}
        onSelectFootballProduct={handleSelectFootballProduct}
      />

      {/* 6. TẦNG 3: CÁC WIDGET TOP 5 DÒNG KÈM LINK CHUYỂN TRANG THEO RBAC */}
      <DashboardQuickWidgets
        isAdmin={isAdmin}
        isStaff={isStaff}
        isWarehouse={isWarehouse}
        recentOrders={data?.recentOrders}
        topSellingProducts={data?.topSellingProducts}
        lowStockAlerts={data?.lowStockAlerts}
        recentReviews={data?.recentReviews}
        loading={loading}
      />

      {/* 7. MODAL BẢNG THỐNG KÊ CHI TIẾT KHI CLICK VÀO BẤT KỲ BIỂU ĐỒ NÀO TRÊN DASHBOARD */}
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
