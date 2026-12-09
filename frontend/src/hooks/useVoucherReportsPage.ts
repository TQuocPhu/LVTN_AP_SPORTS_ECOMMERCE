'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { toast } from 'sonner';
import { reportController } from '@/controllers/report-controller';
import {
  TimeRangePreset,
  TopVoucherStatsItem,
  VoucherGroupStatsItem,
  VoucherReportFilterParams,
  VoucherReportResponse,
} from '@/types/report';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { useChartDrilldownModal } from '@/hooks/useChartDrilldownModal';
import { useRealtimeReportSync } from '@/hooks/useRealtimeReportSync';
import { useExcelExport } from '@/hooks/useExcelExport';
import { exportVoucherReportToExcel } from '@/utils/voucherReportExcelExporter';
import { formatCurrency } from '@/utils/formatters';

export const VOUCHER_TYPE_FILTER_OPTIONS = [
  { value: 'ALL', label: 'Tất cả loại mã' },
  { value: 'FIXED', label: 'Giảm tiền cố định' },
  { value: 'PERCENT', label: 'Giảm theo phần trăm (%)' },
  { value: 'FREESHIP', label: 'Miễn phí vận chuyển' },
] as const;

export const VOUCHER_SCOPE_FILTER_OPTIONS = [
  { value: 'ALL_SCOPES', label: 'Tất cả phạm vi áp dụng' },
  { value: 'ALL', label: 'Toàn sàn / Sản phẩm (ALL)' },
  { value: 'FREESHIP', label: 'Phí vận chuyển (FREESHIP)' },
] as const;

export type VoucherTopLimitOption = 'TOP_5' | 'TOP_10' | 'ALL';

export const TOP_VOUCHER_LIMIT_OPTIONS: { value: VoucherTopLimitOption; label: string }[] = [
  { value: 'TOP_5', label: 'Top 5' },
  { value: 'TOP_10', label: 'Top 10' },
  { value: 'ALL', label: 'Tất cả' },
];

const VOUCHER_TABLE_PAGE_SIZE = 10;

export interface VoucherBreakdownViewItem extends VoucherGroupStatsItem {
  formattedDiscount: string;
  formattedRevenue: string;
  barColorClass: string;
  badgeClass: string;
  barWidthPercent: number;
}

export interface VoucherDailyBarViewItem {
  date: string;
  label: string;
  usageCount: number;
  totalDiscountGranted: number;
  totalOrderRevenue: number;
  formattedDiscount: string;
  formattedRevenue: string;
  heightPercent: number;
}

export interface TopVoucherViewRow extends TopVoucherStatsItem {
  rank: number;
  ruleText: string;
  typeLabel: string;
  typeBadgeClass: string;
  scopeLabel: string;
  scopeBadgeClass: string;
  formattedDiscountGranted: string;
  formattedAvgDiscount: string;
  formattedOrderRevenue: string;
  limitProgressText: string;
  statusLabel: string;
  statusBadgeClass: string;
}

function resolveTypeUiMeta(type: string): { label: string; badgeClass: string; barColorClass: string } {
  switch (type?.toUpperCase()) {
    case 'PERCENT':
      return {
        label: 'Giảm %',
        badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        barColorClass: 'bg-indigo-500',
      };
    case 'FREESHIP':
      return {
        label: 'Freeship',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        barColorClass: 'bg-emerald-500',
      };
    case 'FIXED':
    default:
      return {
        label: 'Giảm tiền',
        badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
        barColorClass: 'bg-amber-500',
      };
  }
}

function resolveScopeUiMeta(scope: string): { label: string; badgeClass: string; barColorClass: string } {
  const upper = scope?.toUpperCase() || 'ALL';
  if (upper === 'FREESHIP') {
    return {
      label: 'FREESHIP (Phí ship)',
      badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
      barColorClass: 'bg-teal-500',
    };
  }
  if (upper === 'ALL') {
    return {
      label: 'ALL (Toàn sàn)',
      badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
      barColorClass: 'bg-orange-500',
    };
  }
  return {
    label: upper,
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    barColorClass: 'bg-slate-500',
  };
}

function formatRuleSummary(item: TopVoucherStatsItem): string {
  const typeUpper = item.type?.toUpperCase();
  if (typeUpper === 'PERCENT') {
    const cap = item.maxDiscountAmount && item.maxDiscountAmount > 0
      ? ` (tối đa ${formatCurrency(item.maxDiscountAmount)})`
      : '';
    return `Giảm ${item.value}%${cap}`;
  }
  return `Giảm ${formatCurrency(item.value || 0)}`;
}

/**
 * Custom Hook quản lý trang Thống Kê Khuyến Mãi & Mã Giảm Giá (/admin/vouchers/reports).
 * Gói gọn toàn bộ trạng thái lọc, đồng bộ thời gian thực, chuẩn bị dữ liệu hiển thị,
 * xuất Excel nhiều Sheet và mở Modal Drill-down danh sách đơn hàng chi tiết.
 */
export function useVoucherReportsPage() {
  const { user, loading: authLoading } = useAdminAuth();
  const drilldown = useChartDrilldownModal();
  const { isExporting, runExport } = useExcelExport();

  const [timeRange, setTimeRange] = useState<TimeRangePreset>('LAST_30_DAYS');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [scopeFilter, setScopeFilter] = useState<string>('ALL_SCOPES');
  const [loading, setLoading] = useState<boolean>(true);
  const [reportData, setReportData] = useState<VoucherReportResponse | null>(null);
  const [hoveredBarIndex, setHoveredBarIndex] = useState<number | null>(null);
  const [topLimit, setTopLimit] = useState<VoucherTopLimitOption>('ALL');
  const [tablePage, setTablePage] = useState<number>(0);
  const requestSeqRef = useRef<number>(0);

  const roleName = user?.roleName?.toUpperCase() || '';
  const hasAccess = roleName === 'ADMIN' || Boolean(user?.permissions?.includes('MANAGE_VOUCHERS'));

  const filterParams = useMemo<VoucherReportFilterParams>(
    () => ({
      timeRange,
      startDate: timeRange === 'CUSTOM' ? startDate : undefined,
      endDate: timeRange === 'CUSTOM' ? endDate : undefined,
      type: typeFilter,
      scope: scopeFilter,
    }),
    [timeRange, startDate, endDate, typeFilter, scopeFilter]
  );

  const loadVoucherReport = useCallback(
    async (silent = false) => {
      if (authLoading || !hasAccess) return;
      const reqId = ++requestSeqRef.current;
      try {
        if (!silent) setLoading(true);
        const res = await reportController.getVoucherReport(filterParams);
        if (reqId !== requestSeqRef.current) return;
        if (res.data) {
          setReportData(res.data);
        }
      } catch (err: any) {
        if (reqId !== requestSeqRef.current) return;
        if (!silent) {
          toast.error(err?.message || 'Không thể tải dữ liệu thống kê mã giảm giá', {
            id: 'voucher-report-load-error',
          });
        }
      } finally {
        if (reqId === requestSeqRef.current && !silent) {
          setLoading(false);
        }
      }
    },
    [authLoading, hasAccess, filterParams]
  );

  useEffect(() => {
    if (authLoading || !hasAccess) return;
    loadVoucherReport(false);
    return () => {
      // Hủy hiệu lực request cũ khi component unmount trong React StrictMode hoặc khi bộ lọc đổi nhanh
      requestSeqRef.current += 1;
    };
  }, [authLoading, hasAccess, loadVoucherReport]);

  useRealtimeReportSync(() => loadVoucherReport(true), { enabled: !authLoading && hasAccess });

  const handlePresetChange = useCallback((preset: TimeRangePreset) => {
    setTimeRange(preset);
    setTablePage(0);
  }, []);

  const handleCustomDateChange = useCallback((start: string, end: string) => {
    setStartDate(start);
    setEndDate(end);
    setTimeRange('CUSTOM');
    setTablePage(0);
  }, []);

  const handleTypeFilterChange = useCallback((nextType: string) => {
    setTypeFilter(nextType);
    setTablePage(0);
  }, []);

  const handleScopeFilterChange = useCallback((nextScope: string) => {
    setScopeFilter(nextScope);
    setTablePage(0);
  }, []);

  const handleTopLimitChange = useCallback((nextLimit: VoucherTopLimitOption) => {
    setTopLimit(nextLimit);
    setTablePage(0);
  }, []);

  const handleResetFilters = useCallback(() => {
    setTimeRange('LAST_30_DAYS');
    setStartDate('');
    setEndDate('');
    setTypeFilter('ALL');
    setScopeFilter('ALL_SCOPES');
    setTopLimit('ALL');
    setTablePage(0);
  }, []);

  const handleRefresh = useCallback(() => {
    loadVoucherReport(false);
  }, [loadVoucherReport]);

  // Mở Modal bảng đơn hàng chi tiết khi click vào 1 mã giảm giá trong Top bảng xếp hạng
  const handleSelectTopVoucher = useCallback(
    (item: TopVoucherStatsItem) => {
      drilldown.openDrilldown({
        mode: 'ORDERS',
        title: `Chi Tiết Đơn Áp Dụng Mã — ${item.code}`,
        subtitle: `${item.name} • ${item.usageCount} đơn hợp lệ trong kỳ (tổng giảm ${formatCurrency(item.totalDiscountGranted)})`,
        timeRange,
        startDate: timeRange === 'CUSTOM' ? startDate : undefined,
        endDate: timeRange === 'CUSTOM' ? endDate : undefined,
        statusGroup: 'VALID',
        couponId: item.couponId,
      });
    },
    [drilldown, timeRange, startDate, endDate]
  );

  // Mở Modal bảng đơn hàng khi click vào thanh Loại mã (FIXED / PERCENT / FREESHIP)
  const handleSelectTypeGroup = useCallback(
    (group: VoucherBreakdownViewItem) => {
      drilldown.openDrilldown({
        mode: 'ORDERS',
        title: `Đơn Hàng Dùng Voucher Loại — ${group.label}`,
        subtitle: `${group.usageCount} đơn hợp lệ trong kỳ (${group.percentage}% lượt dùng • Tổng giảm ${group.formattedDiscount})`,
        timeRange,
        startDate: timeRange === 'CUSTOM' ? startDate : undefined,
        endDate: timeRange === 'CUSTOM' ? endDate : undefined,
        statusGroup: 'VALID',
        couponType: group.key,
        couponScope: scopeFilter !== 'ALL_SCOPES' ? scopeFilter : undefined,
      });
    },
    [drilldown, timeRange, startDate, endDate, scopeFilter]
  );

  // Mở Modal bảng đơn hàng khi click vào thanh Phạm vi (ALL / FREESHIP)
  const handleSelectScopeGroup = useCallback(
    (group: VoucherBreakdownViewItem) => {
      drilldown.openDrilldown({
        mode: 'ORDERS',
        title: `Đơn Hàng Dùng Voucher Phạm Vi — ${group.label}`,
        subtitle: `${group.usageCount} đơn hợp lệ trong kỳ (${group.percentage}% lượt dùng • Tổng giảm ${group.formattedDiscount})`,
        timeRange,
        startDate: timeRange === 'CUSTOM' ? startDate : undefined,
        endDate: timeRange === 'CUSTOM' ? endDate : undefined,
        statusGroup: 'VALID',
        couponScope: group.key,
        couponType: typeFilter !== 'ALL' ? typeFilter : undefined,
      });
    },
    [drilldown, timeRange, startDate, endDate, typeFilter]
  );

  // Mở Modal xem tất cả đơn có dùng voucher khớp bộ lọc hiện tại khi click vào ngày trên biểu đồ xu hướng
  const handleSelectDailyPoint = useCallback(
    (bar: VoucherDailyBarViewItem) => {
      drilldown.openDrilldown({
        mode: 'ORDERS',
        title: `Đơn Hàng Dùng Mã Ngày ${bar.label}`,
        subtitle: `${bar.usageCount} đơn hợp lệ ngày ${bar.date} • Tổng tiền giảm ${bar.formattedDiscount}`,
        timeRange: 'CUSTOM',
        specificDate: bar.date,
        statusGroup: 'VALID',
        couponType: typeFilter !== 'ALL' ? typeFilter : undefined,
        couponScope: scopeFilter !== 'ALL_SCOPES' ? scopeFilter : undefined,
      });
    },
    [drilldown, typeFilter, scopeFilter]
  );

  const handleExportExcel = useCallback(() => {
    if (!reportData) return;
    runExport(async () => {
      return await exportVoucherReportToExcel({
        reportData,
        timeRange,
        startDate,
        endDate,
        typeFilter,
        scopeFilter,
        exportedBy: user?.name || user?.email,
      });
    }, 'Đã xuất báo cáo thống kê khuyến mãi ra tệp Excel thành công!');
  }, [reportData, timeRange, startDate, endDate, typeFilter, scopeFilter, user, runExport]);

  // Chuẩn bị ViewModel đã định dạng sẵn để Component giữ 100% pure UI
  const kpiSummary = useMemo(() => {
    const data = reportData;
    return {
      totalValidOrdersInPeriod: data?.totalValidOrdersInPeriod ?? 0,
      totalOrdersUsingVoucher: data?.totalOrdersUsingVoucher ?? 0,
      voucherUsageRateText: `${(data?.voucherUsageRate ?? 0).toFixed(1)}%`,
      formattedTotalDiscount: formatCurrency(data?.totalDiscountGranted ?? 0),
      formattedOrderRevenue: formatCurrency(data?.totalOrderRevenueWithVoucher ?? 0),
      formattedAvgDiscount: formatCurrency(data?.avgDiscountPerOrder ?? 0),
      activeVouchersCount: data?.activeVouchersCount ?? 0,
      totalConfiguredVouchersCount: data?.totalConfiguredVouchersCount ?? 0,
      usageLimitReachedCount: data?.usageLimitReachedCount ?? 0,
    };
  }, [reportData]);

  const typeBreakdownItems = useMemo<VoucherBreakdownViewItem[]>(() => {
    const list = reportData?.typeBreakdown || [];
    return list.map((item) => {
      const meta = resolveTypeUiMeta(item.key);
      return {
        ...item,
        formattedDiscount: formatCurrency(item.totalDiscountGranted || 0),
        formattedRevenue: formatCurrency(item.totalOrderRevenue || 0),
        barColorClass: meta.barColorClass,
        badgeClass: meta.badgeClass,
        barWidthPercent: item.percentage > 0 ? Math.max(6, Math.min(100, item.percentage)) : 0,
      };
    });
  }, [reportData]);

  const scopeBreakdownItems = useMemo<VoucherBreakdownViewItem[]>(() => {
    const list = reportData?.scopeBreakdown || [];
    return list.map((item) => {
      const meta = resolveScopeUiMeta(item.key);
      return {
        ...item,
        formattedDiscount: formatCurrency(item.totalDiscountGranted || 0),
        formattedRevenue: formatCurrency(item.totalOrderRevenue || 0),
        barColorClass: meta.barColorClass,
        badgeClass: meta.badgeClass,
        barWidthPercent: item.percentage > 0 ? Math.max(6, Math.min(100, item.percentage)) : 0,
      };
    });
  }, [reportData]);

  const dailyChartBars = useMemo<VoucherDailyBarViewItem[]>(() => {
    const series = reportData?.timeSeries || [];
    if (series.length === 0) return [];
    const maxCount = Math.max(1, ...series.map((s) => s.usageCount || 0));
    return series.map((s) => ({
      date: s.date,
      label: s.label,
      usageCount: s.usageCount,
      totalDiscountGranted: s.totalDiscountGranted,
      totalOrderRevenue: s.totalOrderRevenue,
      formattedDiscount: formatCurrency(s.totalDiscountGranted || 0),
      formattedRevenue: formatCurrency(s.totalOrderRevenue || 0),
      heightPercent: Math.max(8, Math.round(((s.usageCount || 0) / maxCount) * 100)),
    }));
  }, [reportData]);

  const hoveredBar = useMemo(() => {
    if (hoveredBarIndex === null || hoveredBarIndex < 0 || hoveredBarIndex >= dailyChartBars.length) {
      return null;
    }
    return dailyChartBars[hoveredBarIndex];
  }, [hoveredBarIndex, dailyChartBars]);

  const topVoucherRows = useMemo<TopVoucherViewRow[]>(() => {
    const list = reportData?.topVouchers || [];
    return list.map((item, idx) => {
      const typeMeta = resolveTypeUiMeta(item.type);
      const scopeMeta = resolveScopeUiMeta(item.categoryScope);
      return {
        ...item,
        rank: idx + 1,
        ruleText: formatRuleSummary(item),
        typeLabel: typeMeta.label,
        typeBadgeClass: typeMeta.badgeClass,
        scopeLabel: scopeMeta.label,
        scopeBadgeClass: scopeMeta.badgeClass,
        formattedDiscountGranted: formatCurrency(item.totalDiscountGranted || 0),
        formattedAvgDiscount: formatCurrency(item.avgDiscountAmount || 0),
        formattedOrderRevenue: formatCurrency(item.totalOrderRevenue || 0),
        limitProgressText: item.usageLimit
          ? `${item.globalUsedCount} / ${item.usageLimit}`
          : `${item.globalUsedCount} / ∞`,
        statusLabel: item.isActive ? 'Đang bật' : 'Tạm dừng',
        statusBadgeClass: item.isActive
          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
          : 'bg-slate-100 text-slate-600 border-slate-200',
      };
    });
  }, [reportData]);

  const limitedTopVoucherRows = useMemo<TopVoucherViewRow[]>(() => {
    if (topLimit === 'TOP_5') {
      return topVoucherRows.slice(0, 5);
    }
    if (topLimit === 'TOP_10') {
      return topVoucherRows.slice(0, 10);
    }
    return topVoucherRows;
  }, [topVoucherRows, topLimit]);

  const tablePagination = useMemo(() => {
    const totalFiltered = limitedTopVoucherRows.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / VOUCHER_TABLE_PAGE_SIZE));
    const currentPage = Math.min(tablePage, totalPages - 1);
    const startIdx = currentPage * VOUCHER_TABLE_PAGE_SIZE;
    const rows = limitedTopVoucherRows.slice(startIdx, startIdx + VOUCHER_TABLE_PAGE_SIZE);
    const displayStart = totalFiltered === 0 ? 0 : startIdx + 1;
    const displayEnd = startIdx + rows.length;
    return {
      rows,
      totalAllVouchers: topVoucherRows.length,
      totalFilteredVouchers: totalFiltered,
      currentPage,
      totalPages,
      canPrev: currentPage > 0,
      canNext: currentPage + 1 < totalPages,
      summaryText:
        totalFiltered === 0
          ? '0 mã'
          : `Hiển thị ${displayStart}–${displayEnd} / ${totalFiltered} mã`,
      pageIndicatorText: `Trang ${totalFiltered === 0 ? 0 : currentPage + 1} / ${totalFiltered === 0 ? 0 : totalPages}`,
    };
  }, [limitedTopVoucherRows, topVoucherRows.length, tablePage]);

  const handlePrevTablePage = useCallback(() => {
    setTablePage((prev) => Math.max(0, prev - 1));
  }, []);

  const handleNextTablePage = useCallback(() => {
    setTablePage((prev) => Math.min(Math.max(0, tablePagination.totalPages - 1), prev + 1));
  }, [tablePagination.totalPages]);

  const hasActiveFilters =
    timeRange !== 'LAST_30_DAYS' ||
    typeFilter !== 'ALL' ||
    scopeFilter !== 'ALL_SCOPES' ||
    topLimit !== 'ALL';

  return {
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
    topVoucherRows,
    paginatedTopVoucherRows: tablePagination.rows,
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
  };
}
