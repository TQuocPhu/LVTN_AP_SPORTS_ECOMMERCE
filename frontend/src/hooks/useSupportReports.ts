'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { adminSupportReportController } from '@/controllers/admin-support-report-controller';
import { supportChatController } from '@/controllers/support-chat-controller';
import {
  SupportConversation,
  SupportReport,
  SupportReportSummary,
} from '@/types/support-chat';

export type SupportReportStatusFilter = 'ALL' | 'PENDING' | 'PROCESSED' | 'REJECTED';

/**
 * Chuẩn hóa danh sách URL ảnh bằng chứng từ chuỗi JSON hoặc mảng do Backend trả về.
 */
function normalizeEvidenceUrls(report: SupportReport): string[] {
  if (Array.isArray(report.evidenceUrls) && report.evidenceUrls.length > 0) {
    return report.evidenceUrls;
  }
  if (Array.isArray(report.evidenceImageUrls)) {
    return report.evidenceImageUrls;
  }
  if (typeof report.evidenceImageUrls === 'string' && report.evidenceImageUrls.trim()) {
    try {
      const parsed = JSON.parse(report.evidenceImageUrls);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

/**
 * Custom Hook quản lý toàn bộ nghiệp vụ trang Quản Lý & Theo Dõi Báo Cáo Vi Phạm (/admin/support-reports).
 * - Admin: Xem, lọc, tìm kiếm toàn bộ báo cáo của nhân viên gửi lên và phê duyệt/bác bỏ trực tiếp.
 * - Staff: Xem, lọc, theo dõi các báo cáo do chính mình đã gửi và ghi chú phản hồi từ Admin.
 */
export function useSupportReports() {
  const { user } = useAdminAuth();

  const isAdmin = user?.roleName === 'ADMIN';
  const hasAccess = Boolean(
    isAdmin || (user?.permissions && user.permissions.includes('SUPPORT_LIVE_CHAT'))
  );

  // Dữ liệu danh sách & thống kê
  const [reports, setReports] = useState<SupportReport[]>([]);
  const [summary, setSummary] = useState<SupportReportSummary>({
    total: 0,
    pending: 0,
    processed: 0,
    rejected: 0,
  });
  const [loading, setLoading] = useState<boolean>(false);

  // Bộ lọc & phân trang
  const [statusFilter, setStatusFilter] = useState<SupportReportStatusFilter>('ALL');
  const [keyword, setKeyword] = useState<string>('');
  const [debouncedKeyword, setDebouncedKeyword] = useState<string>('');
  const [page, setPage] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [totalElements, setTotalElements] = useState<number>(0);
  const pageSize = 10;

  // Modal Xem chi tiết & Phóng to ảnh
  const [detailReport, setDetailReport] = useState<SupportReport | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  // Modal Thẩm tra / Phê duyệt hoặc Không duyệt báo cáo dành riêng cho Admin
  const [reviewTargetReport, setReviewTargetReport] = useState<SupportReport | null>(null);
  const [reviewModalMode, setReviewModalMode] = useState<'review' | 'reject'>('review');
  const [isProcessingReport, setIsProcessingReport] = useState<boolean>(false);
  const [adminReviewNote, setAdminReviewNote] = useState<string>('');
  const [isBanCustomerChecked, setIsBanCustomerChecked] = useState<boolean>(true);
  const [reviewErrorMessage, setReviewErrorMessage] = useState<string | null>(null);

  // Debounce từ khóa tìm kiếm 300ms để tránh spam API
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedKeyword(keyword.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [keyword]);

  // Tải danh sách báo cáo và số liệu thống kê theo vai trò hiện tại
  const loadReports = useCallback(async () => {
    if (!user || !hasAccess) return;
    setLoading(true);
    try {
      const query = {
        status: statusFilter,
        keyword: debouncedKeyword || undefined,
        page,
        size: pageSize,
      };

      const [listRes, summaryRes] = await Promise.all([
        isAdmin
          ? adminSupportReportController.getReports(query)
          : supportChatController.getMySubmittedReports(query),
        isAdmin
          ? adminSupportReportController.getReportSummary()
          : supportChatController.getMySubmittedReportSummary(),
      ]);

      if (listRes?.data) {
        const normalized = (listRes.data.content || []).map((item) => ({
          ...item,
          evidenceUrls: normalizeEvidenceUrls(item),
        }));
        setReports(normalized);
        setTotalPages(listRes.data.totalPages || 0);
        setTotalElements(listRes.data.totalElements || 0);
      }

      if (summaryRes?.data) {
        setSummary(summaryRes.data);
      }
    } catch {
      // Bỏ qua lỗi im lặng khi tải danh sách nền
    } finally {
      setLoading(false);
    }
  }, [user, hasAccess, isAdmin, statusFilter, debouncedKeyword, page, pageSize]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  // Đồng bộ tự động khi có sự kiện WebSocket báo cáo mới hoặc Admin vừa xử lý xong
  useEffect(() => {
    if (typeof window === 'undefined' || !hasAccess) return;
    const handleSync = () => {
      loadReports();
    };
    window.addEventListener('support_reports_updated', handleSync);
    window.addEventListener('support_queue_updated', handleSync);
    return () => {
      window.removeEventListener('support_reports_updated', handleSync);
      window.removeEventListener('support_queue_updated', handleSync);
    };
  }, [hasAccess, loadReports]);

  const handleStatusFilterChange = useCallback((nextStatus: SupportReportStatusFilter) => {
    setStatusFilter(nextStatus);
    setPage(0);
  }, []);

  const handleKeywordChange = useCallback((val: string) => {
    setKeyword(val);
  }, []);

  const handleResetFilters = useCallback(() => {
    setStatusFilter('ALL');
    setKeyword('');
    setDebouncedKeyword('');
    setPage(0);
  }, []);

  // Modal chi tiết báo cáo
  const openDetailModal = useCallback((report: SupportReport) => {
    setDetailReport(report);
  }, []);

  const closeDetailModal = useCallback(() => {
    setDetailReport(null);
  }, []);

  // Modal Phê duyệt / Bác bỏ dành riêng cho Admin
  const openReviewModal = useCallback((report: SupportReport) => {
    if (!isAdmin) return;
    setReviewTargetReport(report);
    setReviewModalMode('review');
    setAdminReviewNote('');
    setIsBanCustomerChecked(true);
    setReviewErrorMessage(null);
  }, [isAdmin]);

  // Modal Không duyệt báo cáo (chế độ nhập lý do từ chối bắt buộc)
  const openRejectModal = useCallback((report: SupportReport) => {
    if (!isAdmin) return;
    setReviewTargetReport(report);
    setReviewModalMode('reject');
    setAdminReviewNote('');
    setIsBanCustomerChecked(false);
    setReviewErrorMessage(null);
  }, [isAdmin]);

  const closeReviewModal = useCallback(() => {
    if (isProcessingReport) return;
    setReviewTargetReport(null);
    setReviewErrorMessage(null);
  }, [isProcessingReport]);

  // Chuyển đổi SupportReport sang định dạng SupportConversation cho AdminReportReviewModalUI
  const reviewConversationPayload = useMemo<SupportConversation | null>(() => {
    if (!reviewTargetReport) return null;
    return {
      id: reviewTargetReport.conversationId,
      customerId: reviewTargetReport.reportedCustomerId,
      customerName: reviewTargetReport.reportedCustomerName,
      customerEmail: reviewTargetReport.reportedCustomerEmail,
      subject: `Báo cáo vi phạm #${reviewTargetReport.id}`,
      status: reviewTargetReport.conversationStatus || 'IN_PROGRESS',
      createdAt: reviewTargetReport.createdAt,
      lastMessageAt: reviewTargetReport.createdAt,
      hasPendingReport: reviewTargetReport.status === 'PENDING',
      pendingReportId: reviewTargetReport.id,
      pendingReportReason: reviewTargetReport.reason,
      pendingReportEvidenceUrls: reviewTargetReport.evidenceUrls || [],
      pendingReportedByStaffName: reviewTargetReport.reportedByStaffName,
      pendingReportCreatedAt: reviewTargetReport.createdAt,
    };
  }, [reviewTargetReport]);

  const handleProcessReport = useCallback(async () => {
    if (!reviewTargetReport || !isAdmin) return;
    setIsProcessingReport(true);
    setReviewErrorMessage(null);
    try {
      const res = await adminSupportReportController.processReport(reviewTargetReport.id, {
        banCustomer: isBanCustomerChecked,
        adminNote: adminReviewNote.trim() || undefined,
      });
      if (res?.data) {
        setReviewTargetReport(null);
        setAdminReviewNote('');
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('support_reports_updated'));
          window.dispatchEvent(new CustomEvent('support_queue_updated'));
        }
        await loadReports();
      }
    } catch (err: any) {
      setReviewErrorMessage(err?.message || 'Không thể phê duyệt báo cáo vi phạm.');
    } finally {
      setIsProcessingReport(false);
    }
  }, [reviewTargetReport, isAdmin, isBanCustomerChecked, adminReviewNote, loadReports]);

  const handleRejectReport = useCallback(async () => {
    if (!reviewTargetReport || !isAdmin) return;
    if (!adminReviewNote.trim()) {
      setReviewErrorMessage(
        'Vui lòng nhập lý do từ chối/bác bỏ báo cáo để nhân viên hỗ trợ nắm thông tin.'
      );
      return;
    }
    setIsProcessingReport(true);
    setReviewErrorMessage(null);
    try {
      const res = await adminSupportReportController.rejectReport(reviewTargetReport.id, {
        adminNote: adminReviewNote.trim(),
      });
      if (res?.data) {
        setReviewTargetReport(null);
        setAdminReviewNote('');
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('support_reports_updated'));
          window.dispatchEvent(new CustomEvent('support_queue_updated'));
        }
        await loadReports();
      }
    } catch (err: any) {
      setReviewErrorMessage(err?.message || 'Không thể bác bỏ báo cáo vi phạm.');
    } finally {
      setIsProcessingReport(false);
    }
  }, [reviewTargetReport, isAdmin, adminReviewNote, loadReports]);

  return {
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
    refreshReports: loadReports,
    // Xem chi tiết & phóng to ảnh
    detailReport,
    openDetailModal,
    closeDetailModal,
    previewImageUrl,
    setPreviewImageUrl,
    // Thẩm tra / Phê duyệt hoặc Không duyệt báo cáo (Admin)
    isReviewModalOpen: Boolean(reviewTargetReport),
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
  };
}
