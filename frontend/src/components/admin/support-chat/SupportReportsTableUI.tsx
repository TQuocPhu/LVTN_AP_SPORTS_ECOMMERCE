'use client';

import React from 'react';
import Link from 'next/link';
import {
  Search,
  RefreshCw,
  Eye,
  ShieldAlert,
  MessageSquare,
  CheckCircle2,
  XCircle,
  Clock,
  Image as ImageIcon,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import { SupportReport } from '@/types/support-chat';
import { SupportReportStatusFilter } from '@/hooks/useSupportReports';

interface Props {
  isAdmin: boolean;
  reports: SupportReport[];
  loading: boolean;
  statusFilter: SupportReportStatusFilter;
  keyword: string;
  page: number;
  pageSize: number;
  totalPages: number;
  totalElements: number;
  onStatusFilterChange: (status: SupportReportStatusFilter) => void;
  onKeywordChange: (val: string) => void;
  onResetFilters: () => void;
  onPageChange: (page: number) => void;
  onRefresh: () => void;
  onViewDetail: (report: SupportReport) => void;
  onOpenReview: (report: SupportReport) => void;
  onOpenReject: (report: SupportReport) => void;
  onPreviewImage: (url: string) => void;
}

const ADMIN_STATUS_TABS: { key: SupportReportStatusFilter; label: string }[] = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'PENDING', label: 'Chờ thẩm tra' },
  { key: 'PROCESSED', label: 'Đã phê duyệt' },
  { key: 'REJECTED', label: 'Không duyệt' },
];

const STAFF_STATUS_TABS: { key: SupportReportStatusFilter; label: string }[] = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'PENDING', label: 'Chờ Admin duyệt' },
  { key: 'PROCESSED', label: 'Đã phê duyệt' },
  { key: 'REJECTED', label: 'Admin không duyệt' },
];

/**
 * Pure Presentation Component: Bảng danh sách & bộ lọc Báo Cáo Vi Phạm.
 * Giao diện sáng chuẩn Quản trị (không sử dụng Dark mode), không chứa useState/useEffect.
 */
export function SupportReportsTableUI({
  isAdmin,
  reports,
  loading,
  statusFilter,
  keyword,
  page,
  pageSize,
  totalPages,
  totalElements,
  onStatusFilterChange,
  onKeywordChange,
  onResetFilters,
  onPageChange,
  onRefresh,
  onViewDetail,
  onOpenReview,
  onOpenReject,
  onPreviewImage,
}: Props) {
  const renderStatusBadge = (report: SupportReport) => {
    if (report.status === 'PENDING') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
          <Clock className="w-3 h-3 text-amber-600" />
          <span>{isAdmin ? 'Chờ thẩm tra' : 'Chờ Admin duyệt'}</span>
        </span>
      );
    }
    if (report.status === 'PROCESSED') {
      return (
        <div className="flex flex-col gap-1 items-start">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
            <span>Đã phê duyệt</span>
          </span>
          {report.customerStatus === 'banned' && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
              Đã khóa tài khoản
            </span>
          )}
        </div>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
        <XCircle className="w-3 h-3 text-slate-500" />
        <span>Không duyệt</span>
      </span>
    );
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      {/* Thanh công cụ lọc & tìm kiếm */}
      <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50/60">
        {/* Tabs trạng thái */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(isAdmin ? ADMIN_STATUS_TABS : STAFF_STATUS_TABS).map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onStatusFilterChange(tab.key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                  active
                    ? 'bg-orange-600 text-white border-orange-600 shadow-2xs'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tìm kiếm & Làm mới */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => onKeywordChange(e.target.value)}
              placeholder={
                isAdmin
                  ? 'Tìm khách hàng, nhân viên, lý do...'
                  : 'Tìm tên/email khách hàng, lý do...'
              }
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-white border border-slate-200 text-slate-800 placeholder:text-slate-400 focus:outline-hidden focus:border-orange-500"
            />
          </div>

          {(statusFilter !== 'ALL' || keyword) && (
            <button
              type="button"
              onClick={onResetFilters}
              className="p-2 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
              title="Đặt lại bộ lọc"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
            title="Làm mới danh sách"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-orange-600' : ''}`} />
            <span className="hidden sm:inline">Làm mới</span>
          </button>
        </div>
      </div>

      {/* Bảng dữ liệu */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              <th className="py-3 px-4">Mã / Ca Chat</th>
              <th className="py-3 px-4">
                {isAdmin ? 'Khách Hàng Bị Báo Cáo' : 'Khách Hàng Đã Báo Cáo'}
              </th>
              {isAdmin && <th className="py-3 px-4">Nhân Viên Gửi</th>}
              <th className="py-3 px-4">Lý Do & Bằng Chứng</th>
              <th className="py-3 px-4">Trạng Thái</th>
              <th className="py-3 px-4">
                {isAdmin ? 'Quyết Định / Ghi Chú' : 'Phản Hồi Của Admin'}
              </th>
              <th className="py-3 px-4 text-right">Thao Tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {loading ? (
              <tr>
                <td colSpan={isAdmin ? 7 : 6} className="py-12 text-center text-slate-500">
                  <div className="inline-flex items-center gap-2">
                    <RefreshCw className="w-4 h-4 animate-spin text-orange-500" />
                    <span>Đang tải danh sách báo cáo vi phạm...</span>
                  </div>
                </td>
              </tr>
            ) : reports.length === 0 ? (
              <tr>
                <td colSpan={isAdmin ? 7 : 6} className="py-14 text-center text-slate-400">
                  <ShieldAlert className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                  <p className="font-semibold text-slate-600">Chưa có báo cáo vi phạm nào phù hợp</p>
                  <p className="text-[11px] mt-0.5">
                    {isAdmin
                      ? 'Các báo cáo vi phạm do nhân viên CSKH gửi lên sẽ hiển thị tại đây.'
                      : 'Các báo cáo vi phạm bạn gửi trong tổng đài hỗ trợ sẽ được lưu lịch sử tại đây.'}
                  </p>
                </td>
              </tr>
            ) : (
              reports.map((report) => {
                const urls = report.evidenceUrls || [];
                return (
                  <tr key={report.id} className="hover:bg-slate-50/80 transition-colors align-top">
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="font-bold text-slate-900 block">#{report.id}</span>
                      <span className="text-[11px] text-slate-500 font-mono">
                        Ca #{report.conversationId}
                      </span>
                      <span className="block text-[10px] text-slate-400 mt-1">
                        {new Date(report.createdAt).toLocaleString('vi-VN')}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 min-w-[180px]">
                      <p className="font-bold text-slate-800">{report.reportedCustomerName}</p>
                      <p className="text-[11px] text-slate-500 font-mono">
                        {report.reportedCustomerEmail}
                      </p>
                    </td>

                    {isAdmin && (
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="font-semibold text-slate-700">
                          {report.reportedByStaffName}
                        </span>
                      </td>
                    )}

                    <td className="py-3.5 px-4 max-w-[300px]">
                      <p className="text-slate-700 line-clamp-2 leading-relaxed whitespace-pre-wrap">
                        {report.reason}
                      </p>
                      {urls.length > 0 && (
                        <div className="flex items-center gap-1.5 mt-2">
                          {urls.slice(0, 3).map((url, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => onPreviewImage(url)}
                              className="w-10 h-10 rounded-lg overflow-hidden border border-slate-200 hover:border-orange-400 transition-colors cursor-pointer shrink-0 bg-slate-100"
                              title="Bấm để phóng to ảnh bằng chứng"
                            >
                              <img
                                src={url}
                                alt={`Bằng chứng ${idx + 1}`}
                                className="w-full h-full object-cover"
                              />
                            </button>
                          ))}
                          <span className="text-[10px] text-slate-400 flex items-center gap-0.5 ml-0.5">
                            <ImageIcon className="w-3 h-3" />
                            {urls.length}
                          </span>
                        </div>
                      )}
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {renderStatusBadge(report)}
                    </td>

                    <td className="py-3.5 px-4 max-w-[230px]">
                      {report.status === 'PENDING' ? (
                        <span
                          className={`text-[11px] italic ${
                            isAdmin ? 'text-amber-600 font-medium' : 'text-slate-400'
                          }`}
                        >
                          {isAdmin
                            ? 'Chưa xử lý (Cần thẩm tra)'
                            : 'Đang chờ Quản trị viên thẩm tra...'}
                        </span>
                      ) : (
                        <div className="space-y-1">
                          <p className="text-[11px] text-slate-700 line-clamp-2">
                            {report.adminNote || 'Không có ghi chú thêm'}
                          </p>
                          {isAdmin ? (
                            (report.processedAt || report.resolvedAt) && (
                              <p className="text-[10px] text-slate-500">
                                Xử lý lúc:{' '}
                                <span className="font-semibold text-slate-700">
                                  {new Date(
                                    (report.processedAt || report.resolvedAt) as string
                                  ).toLocaleString('vi-VN')}
                                </span>
                              </p>
                            )
                          ) : (
                            (report.processedByAdminName || report.resolvedByAdminName) && (
                              <p className="text-[10px] text-slate-500">
                                Người duyệt:{' '}
                                <span className="font-semibold text-slate-700">
                                  {report.processedByAdminName || report.resolvedByAdminName}
                                </span>
                              </p>
                            )
                          )}
                        </div>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5 justify-end">
                        {isAdmin && report.status === 'PENDING' && (
                          <>
                            <button
                              type="button"
                              onClick={() => onOpenReview(report)}
                              className="p-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white transition-colors cursor-pointer shadow-2xs"
                              title="Thẩm tra & Duyệt báo cáo vi phạm"
                              aria-label="Thẩm tra & Duyệt báo cáo vi phạm"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenReject(report)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-700 border border-slate-200 hover:border-rose-300 transition-colors cursor-pointer"
                              title="Không duyệt báo cáo (nhập lý do)"
                              aria-label="Không duyệt báo cáo"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() => onViewDetail(report)}
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
                          title="Xem chi tiết báo cáo"
                          aria-label="Xem chi tiết báo cáo"
                        >
                          <Eye className="w-4 h-4" />
                        </button>

                        <Link
                          href={`/admin/support-chat?conversationId=${report.conversationId}`}
                          className="p-1.5 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 transition-colors inline-flex items-center justify-center"
                          title="Mở đoạn chat gốc của ca hỗ trợ"
                          aria-label="Mở đoạn chat gốc"
                        >
                          <MessageSquare className="w-4 h-4" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Phân trang */}
      {totalElements > 0 && (
        <div className="px-4 py-3 bg-slate-50/70 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-600">
          <span>
            Hiển thị{' '}
            <strong>
              {page * pageSize + 1} - {Math.min((page + 1) * pageSize, totalElements)}
            </strong>{' '}
            trên tổng số <strong>{totalElements}</strong> báo cáo
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onPageChange(Math.max(0, page - 1))}
              disabled={page <= 0 || loading}
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              aria-label="Trang trước"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2.5 font-semibold text-slate-700">
              Trang {page + 1} / {Math.max(1, totalPages)}
            </span>
            <button
              type="button"
              onClick={() => onPageChange(page + 1)}
              disabled={page + 1 >= totalPages || loading}
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              aria-label="Trang sau"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
