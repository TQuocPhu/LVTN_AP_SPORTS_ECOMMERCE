import {
  TimeRangePreset,
  TopVoucherStatsItem,
  VoucherReportResponse,
} from '@/types/report';
import { downloadStyledExcelWorkbook, ExcelSheetConfig } from '@/utils/excelExportBuilder';
import { getFriendlyTimeRangeLabel } from '@/utils/reportExportPrinter';

export interface VoucherReportExportParams {
  reportData: VoucherReportResponse;
  timeRange: TimeRangePreset;
  startDate?: string;
  endDate?: string;
  typeFilter: string;
  scopeFilter: string;
  exportedBy?: string;
}

function formatTypeText(type: string): string {
  switch (type?.toUpperCase()) {
    case 'FIXED':
      return 'Giảm tiền cố định';
    case 'PERCENT':
      return 'Giảm theo %';
    case 'FREESHIP':
      return 'Miễn phí vận chuyển';
    default:
      return type || '---';
  }
}

function formatScopeText(scope: string): string {
  const upper = scope?.toUpperCase();
  if (!upper || upper === 'ALL_SCOPES') return 'Tất cả phạm vi';
  if (upper === 'ALL' || upper === 'ORDER_ALL') return 'Toàn sàn / Sản phẩm (ALL)';
  if (upper === 'FREESHIP') return 'Phí vận chuyển (FREESHIP)';
  return scope;
}

/**
 * Xuất báo cáo Thống kê Chương trình Khuyến mãi & Mã giảm giá ra tệp Excel (.xlsx) nhiều Sheet chuẩn định dạng kế toán.
 * Trả về tổng số dòng dữ liệu chính đã xuất.
 */
export async function exportVoucherReportToExcel(params: VoucherReportExportParams): Promise<number> {
  const {
    reportData,
    timeRange,
    startDate,
    endDate,
    typeFilter,
    scopeFilter,
    exportedBy,
  } = params;

  const periodLabel = getFriendlyTimeRangeLabel(timeRange, startDate, endDate);
  const typeLabel = typeFilter === 'ALL' ? 'Tất cả loại mã' : formatTypeText(typeFilter);
  const scopeLabel = scopeFilter === 'ALL_SCOPES' ? 'Tất cả phạm vi' : formatScopeText(scopeFilter);
  const filterSummary = `Kỳ: ${periodLabel} | Loại: ${typeLabel} | Phạm vi: ${scopeLabel}`;
  const dateStamp = new Date().toISOString().slice(0, 10);

  const summaryRows = [
    { label: 'Tổng đơn hàng hợp lệ toàn kỳ', value: reportData.totalValidOrdersInPeriod, type: 'number' as const },
    { label: 'Số đơn hợp lệ có sử dụng mã (khớp lọc)', value: reportData.totalOrdersUsingVoucher, type: 'number' as const },
    { label: 'Tỷ lệ đơn áp dụng voucher (%)', value: reportData.voucherUsageRate, type: 'percent' as const },
    { label: 'Tổng số tiền đã giảm nhờ voucher', value: reportData.totalDiscountGranted, type: 'currency' as const },
    { label: 'Tổng doanh thu đơn có dùng mã', value: reportData.totalOrderRevenueWithVoucher, type: 'currency' as const },
    { label: 'Mức giảm trung bình / đơn dùng mã', value: reportData.avgDiscountPerOrder, type: 'currency' as const },
    {
      label: 'Tình trạng mã cấu hình (Đang bật / Tổng / Hết lượt)',
      value: `${reportData.activeVouchersCount} đang bật / ${reportData.totalConfiguredVouchersCount} tổng / ${reportData.usageLimitReachedCount} hết lượt`,
      type: 'text' as const,
    },
  ];

  // Sheet 1: Tổng quan & Bảng xếp hạng Top Mã Giảm Giá
  const topVouchersSheet: ExcelSheetConfig<TopVoucherStatsItem> = {
    sheetName: 'Top ma giam gia',
    title: 'BÁO CÁO THỐNG KÊ HIỆU QUẢ KHUYẾN MÃI & MÃ GIẢM GIÁ',
    filterSummary,
    exportedBy,
    summaryRows,
    columns: [
      { header: 'STT', key: 'stt', type: 'number', width: 7, valueGetter: (_r, idx) => idx + 1 },
      { header: 'Mã Voucher', key: 'code', type: 'text', width: 18 },
      { header: 'Tên chương trình', key: 'name', type: 'text', width: 32 },
      {
        header: 'Loại mã',
        key: 'type',
        type: 'text',
        width: 20,
        valueGetter: (r) => formatTypeText(r.type),
      },
      {
        header: 'Phạm vi áp dụng',
        key: 'categoryScope',
        type: 'text',
        width: 24,
        valueGetter: (r) => formatScopeText(r.categoryScope),
      },
      { header: 'Lượt dùng (Hợp lệ)', key: 'usageCount', type: 'number', width: 18 },
      { header: 'Đơn hoàn tất', key: 'completedCount', type: 'number', width: 14 },
      { header: 'Đơn hủy/hoàn', key: 'cancelledOrReturnedCount', type: 'number', width: 14 },
      { header: 'Tỷ trọng lượt (%)', key: 'usagePercentage', type: 'percent', width: 16 },
      { header: 'Tổng tiền đã giảm', key: 'totalDiscountGranted', type: 'currency', width: 20 },
      { header: 'Giảm TB / đơn', key: 'avgDiscountAmount', type: 'currency', width: 18 },
      { header: 'Doanh thu đơn có mã', key: 'totalOrderRevenue', type: 'currency', width: 22 },
      {
        header: 'Giới hạn lượt hệ thống',
        key: 'usageLimitText',
        type: 'text',
        width: 20,
        valueGetter: (r) => (r.usageLimit ? `${r.globalUsedCount} / ${r.usageLimit}` : `${r.globalUsedCount} (Không giới hạn)`),
      },
      {
        header: 'Trạng thái hiện tại',
        key: 'activeLabel',
        type: 'text',
        width: 16,
        valueGetter: (r) => (r.isActive ? 'Đang kích hoạt' : 'Đang tạm dừng'),
      },
    ],
    rows: reportData.topVouchers || [],
  };

  // Sheet 2: Cơ cấu theo Loại mã & Phạm vi áp dụng
  const breakdownRows = [
    ...(reportData.typeBreakdown || []).map((item) => ({
      dimension: 'Theo Loại Mã',
      key: item.key,
      label: item.label,
      usageCount: item.usageCount,
      percentage: item.percentage,
      totalDiscountGranted: item.totalDiscountGranted,
      totalOrderRevenue: item.totalOrderRevenue,
    })),
    ...(reportData.scopeBreakdown || []).map((item) => ({
      dimension: 'Theo Phạm Vi Áp Dụng',
      key: item.key,
      label: item.label,
      usageCount: item.usageCount,
      percentage: item.percentage,
      totalDiscountGranted: item.totalDiscountGranted,
      totalOrderRevenue: item.totalOrderRevenue,
    })),
  ];

  const breakdownSheet: ExcelSheetConfig<(typeof breakdownRows)[number]> = {
    sheetName: 'Co cau loai & pham vi',
    title: 'PHÂN BỔ LƯỢT DÙNG VOUCHER THEO LOẠI MÃ & PHẠM VI ÁP DỤNG',
    filterSummary,
    exportedBy,
    columns: [
      { header: 'STT', key: 'stt', type: 'number', width: 7, valueGetter: (_r, idx) => idx + 1 },
      { header: 'Nhóm phân tích', key: 'dimension', type: 'text', width: 24 },
      { header: 'Mã phân loại', key: 'key', type: 'text', width: 16 },
      { header: 'Mô tả phân loại', key: 'label', type: 'text', width: 30 },
      { header: 'Số lượt sử dụng', key: 'usageCount', type: 'number', width: 16 },
      { header: 'Tỷ trọng lượt (%)', key: 'percentage', type: 'percent', width: 16 },
      { header: 'Tổng tiền đã giảm', key: 'totalDiscountGranted', type: 'currency', width: 22 },
      { header: 'Doanh thu đơn hàng', key: 'totalOrderRevenue', type: 'currency', width: 22 },
    ],
    rows: breakdownRows,
  };

  // Sheet 3: Diễn biến theo ngày
  const timeSeriesSheet: ExcelSheetConfig<VoucherReportResponse['timeSeries'][number]> = {
    sheetName: 'Xu huong theo ngay',
    title: 'DIỄN BIẾN LƯỢT DÙNG & TIỀN GIẢM VOUCHER THEO NGÀY',
    filterSummary,
    exportedBy,
    columns: [
      { header: 'STT', key: 'stt', type: 'number', width: 7, valueGetter: (_r, idx) => idx + 1 },
      { header: 'Ngày', key: 'date', type: 'date', width: 16 },
      { header: 'Số lượt áp dụng', key: 'usageCount', type: 'number', width: 18 },
      { header: 'Tổng tiền đã giảm', key: 'totalDiscountGranted', type: 'currency', width: 22 },
      { header: 'Doanh thu đơn có mã', key: 'totalOrderRevenue', type: 'currency', width: 24 },
    ],
    rows: reportData.timeSeries || [],
  };

  await downloadStyledExcelWorkbook(`Bao_Cao_Thong_Ke_Voucher_${dateStamp}.xlsx`, [
    topVouchersSheet,
    breakdownSheet,
    timeSeriesSheet,
  ]);

  return (reportData.topVouchers?.length || 0) + breakdownRows.length;
}
