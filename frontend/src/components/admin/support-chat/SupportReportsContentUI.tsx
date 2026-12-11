'use client';

import React from 'react';
import Link from 'next/link';
import {
  ShieldAlert,
  Clock,
  CheckCircle2,
  XCircle,
  FileText,
  Headphones,
  Loader2,
  X,
} from 'lucide-react';
import { useSupportReports } from '@/hooks/useSupportReports';
import { SupportReportsTableUI } from './SupportReportsTableUI';
import { SupportReportDetailModalUI } from './SupportReportDetailModalUI';
import AdminReportReviewModalUI from './AdminReportReviewModalUI';

/**
 * Pure Presentation Container: Trung tâm Quản Lý (Admin) & Theo Dõi (Staff) Báo Cáo Vi Phạm.
 * Tuân thủ nghiêm ngặt Layer Architecture: không chứa useState/useEffect, nhận toàn bộ dữ liệu từ useSupportReports hook.
 */
export function SupportReportsContentUI() {
  const {
    user,
    isAdmin,
    hasAccess,
    reports,
    summary,
    loading,
    statusFilter,
    keyword,
    page,
    pageSize,
    totalPages,
    totalElements,
    setPage,
    handleStatusFilterChange,
    handleKeywordChange,
    handleResetFilters,
    refreshReports,
    detailReport,
    openDetailModal,
    closeDetailModal,
    previewImageUrl,
    setPreviewImageUrl,
    isReviewModalOpen,
    reviewModalMode,
    reviewConversationPayload,
    isProcessingReport,
    adminReviewNote,
    setAdminReviewNote,
    isBanCustomerChecked,
    setIsBanCustomerChecked,
    reviewErrorMessage,
    openReviewModal,
    openRejectModal,
    closeReviewModal,
    handleProcessReport,
    handleRejectReport,
  } = useSupportReports();

  if (!user) {
    return (
      <div className="flex-1 flex items-center justify-center p-12 text-slate-600">
        <Loader2 className="w-7 h-7 animate-spin text-orange-500 mr-2" />
        <span className="text-sm">Đang kiểm tra quyền truy cập...</span>
      </div>
    );
  }

  if (!hasAccess) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center space-y-3 bg-white rounded-2xl border border-slate-200">
        <ShieldAlert className="w-12 h-12 text-red-500" />
        <h3 className="font-bold text-base text-slate-900">Không Có Quyền Truy Cập</h3>
        <p className="text-xs text-slate-500 max-w-md">
          Tài khoản của bạn chưa được cấp quyền hỗ trợ trực tuyến (&ldquo;SUPPORT_LIVE_CHAT&rdquo;) để xem mục báo cáo vi phạm.
        </p>
      </div>
    );
  }

  const statCards = [
    {
      label: isAdmin ? 'Tổng báo cáo' : 'Báo cáo đã gửi',
      value: summary.total,
      icon: FileText,
      boxClass: 'bg-slate-50 border-slate-200 text-slate-800',
      iconClass: 'text-slate-600 bg-white border-slate-200',
    },
    {
      label: isAdmin ? 'Cần thẩm tra' : 'Chờ Admin duyệt',
      value: summary.pending,
      icon: Clock,
      boxClass: 'bg-amber-50/70 border-amber-200 text-amber-900',
      iconClass: 'text-amber-600 bg-white border-amber-200',
    },
    {
      label: isAdmin ? 'Đã phê duyệt' : 'Admin đã duyệt',
      value: summary.processed,
      icon: CheckCircle2,
      boxClass: 'bg-emerald-50/70 border-emerald-200 text-emerald-900',
      iconClass: 'text-emerald-600 bg-white border-emerald-200',
    },
    {
      label: isAdmin ? 'Không duyệt' : 'Admin không duyệt',
      value: summary.rejected,
      icon: XCircle,
      boxClass: 'bg-slate-50 border-slate-200 text-slate-700',
      iconClass: 'text-slate-500 bg-white border-slate-200',
    },
  ];

  return (
    <div className="space-y-6 pb-12">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2.5">
            <ShieldAlert className="w-7 h-7 text-red-600" />
            <span>
              {isAdmin
                ? 'Quản Lý Báo Cáo Vi Phạm Khách Hàng'
                : 'Báo Cáo Vi Phạm Tôi Đã Gửi'}
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {isAdmin
              ? 'Xem xét, thẩm tra bằng chứng và phê duyệt xử lý các báo cáo vi phạm tiêu chuẩn cộng đồng từ nhân viên CSKH.'
              : 'Theo dõi trạng thái xử lý và phản hồi của Quản trị viên đối với các báo cáo vi phạm bạn đã gửi lên.'}
          </p>
        </div>

        <Link
          href="/admin/support-chat"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold shadow-xs transition-colors self-start sm:self-auto"
        >
          <Headphones className="w-4 h-4" />
          <span>Về Tổng Đài Hỗ Trợ</span>
        </Link>
      </div>

      {/* Thẻ thống kê nhanh */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {statCards.map((card) => {
          const IconComp = card.icon;
          return (
            <div
              key={card.label}
              className={`p-4 rounded-2xl border flex items-center justify-between ${card.boxClass}`}
            >
              <div>
                <p className="text-[11px] font-semibold opacity-75">{card.label}</p>
                <p className="text-2xl font-black mt-1 tabular-nums">{card.value}</p>
              </div>
              <div className={`w-10 h-10 rounded-xl border flex items-center justify-center ${card.iconClass}`}>
                <IconComp className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Bảng danh sách */}
      <SupportReportsTableUI
        isAdmin={isAdmin}
        reports={reports}
        loading={loading}
        statusFilter={statusFilter}
        keyword={keyword}
        page={page}
        pageSize={pageSize}
        totalPages={totalPages}
        totalElements={totalElements}
        onStatusFilterChange={handleStatusFilterChange}
        onKeywordChange={handleKeywordChange}
        onResetFilters={handleResetFilters}
        onPageChange={setPage}
        onRefresh={refreshReports}
        onViewDetail={openDetailModal}
        onOpenReview={openReviewModal}
        onOpenReject={openRejectModal}
        onPreviewImage={(url) => setPreviewImageUrl(url)}
      />

      {/* Modal Xem chi tiết */}
      <SupportReportDetailModalUI
        report={detailReport}
        isAdmin={isAdmin}
        onClose={closeDetailModal}
        onPreviewImage={(url) => setPreviewImageUrl(url)}
        onOpenReview={openReviewModal}
      />

      {/* Modal Phê duyệt / Bác bỏ dành riêng cho Admin (tái sử dụng component có sẵn) */}
      <AdminReportReviewModalUI
        isOpen={isReviewModalOpen}
        isProcessing={isProcessingReport}
        conversation={reviewConversationPayload}
        banCustomer={isBanCustomerChecked}
        adminNote={adminReviewNote}
        errorMessage={reviewErrorMessage}
        mode={reviewModalMode}
        onBanCustomerChange={setIsBanCustomerChecked}
        onAdminNoteChange={setAdminReviewNote}
        onClose={closeReviewModal}
        onProcess={handleProcessReport}
        onReject={handleRejectReport}
        onOpenPreviewModal={(url) => setPreviewImageUrl(url)}
      />

      {/* Modal phóng to ảnh bằng chứng */}
      {previewImageUrl && (
        <div
          role="dialog"
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4 backdrop-blur-xs"
          onClick={() => setPreviewImageUrl(null)}
        >
          <div className="relative max-w-4xl max-h-[90vh]">
            <img
              src={previewImageUrl}
              alt="Phóng to bằng chứng vi phạm"
              className="max-w-full max-h-[85vh] object-contain rounded-2xl shadow-2xl"
            />
            <button
              type="button"
              onClick={() => setPreviewImageUrl(null)}
              className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-slate-800 text-white flex items-center justify-center hover:bg-orange-500 transition-colors shadow-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
