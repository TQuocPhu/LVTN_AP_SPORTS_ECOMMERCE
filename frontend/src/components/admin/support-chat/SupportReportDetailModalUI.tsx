'use client';

import React from 'react';
import Link from 'next/link';
import {
  X,
  ShieldAlert,
  User,
  Calendar,
  ExternalLink,
  MessageSquare,
  CheckCircle2,
  XCircle,
  Clock,
} from 'lucide-react';
import { SupportReport } from '@/types/support-chat';

interface Props {
  report: SupportReport | null;
  isAdmin: boolean;
  onClose: () => void;
  onPreviewImage: (url: string) => void;
  onOpenReview: (report: SupportReport) => void;
}

/**
 * Pure Presentation Modal: Xem chi tiết nội dung Báo Cáo Vi Phạm & Kết quả xử lý.
 * Tuân thủ Layer Architecture: Không chứa useState/useEffect.
 */
export function SupportReportDetailModalUI({
  report,
  isAdmin,
  onClose,
  onPreviewImage,
  onOpenReview,
}: Props) {
  if (!report) return null;

  const urls = report.evidenceUrls || [];
  const processedAt = report.processedAt || report.resolvedAt;
  const processedBy = report.processedByAdminName || report.resolvedByAdminName;

  return (
    <div
      role="dialog"
      aria-label="Chi tiết báo cáo vi phạm"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden">
        {/* Header */}
        <div className="p-4 px-6 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900">
                Chi Tiết Báo Cáo Vi Phạm #{report.id}
              </h3>
              <p className="text-[11px] text-slate-500">
                Liên kết phiên hỗ trợ: Ca #{report.conversationId}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto text-xs">
          {/* Trạng thái tổng quan */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
            <span className="font-semibold text-slate-600">Trạng thái báo cáo:</span>
            {report.status === 'PENDING' ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                <Clock className="w-3.5 h-3.5" /> {isAdmin ? 'Chờ thẩm tra' : 'Chờ Quản trị viên duyệt'}
              </span>
            ) : report.status === 'PROCESSED' ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <CheckCircle2 className="w-3.5 h-3.5" /> Đã phê duyệt
                {report.customerStatus === 'banned' ? ' (Đã khóa tài khoản)' : ''}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                <XCircle className="w-3.5 h-3.5" /> Không duyệt
              </span>
            )}
          </div>

          {/* Thông tin khách & nhân viên */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div>
              <span className="text-[11px] text-slate-400 block mb-0.5">
                {isAdmin ? 'Khách hàng bị báo cáo:' : 'Khách hàng đã báo cáo:'}
              </span>
              <p className="font-bold text-slate-800">{report.reportedCustomerName}</p>
              <p className="text-slate-500 font-mono text-[11px]">{report.reportedCustomerEmail}</p>
            </div>
            <div>
              <span className="text-[11px] text-slate-400 block mb-0.5">
                {isAdmin ? 'Nhân viên gửi báo cáo:' : 'Thời gian bạn gửi báo cáo:'}
              </span>
              {isAdmin && (
                <p className="font-semibold text-slate-700 flex items-center gap-1">
                  <User className="w-3.5 h-3.5 text-slate-400" />
                  <span>{report.reportedByStaffName}</span>
                </p>
              )}
              <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                <Calendar className="w-3 h-3 text-slate-400" />
                <span>{new Date(report.createdAt).toLocaleString('vi-VN')}</span>
              </p>
            </div>
          </div>

          {/* Lý do báo cáo */}
          <div>
            <p className="text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">
              Lý do & Trích dẫn vi phạm
            </p>
            <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 text-slate-800 leading-relaxed whitespace-pre-wrap">
              {report.reason}
            </div>
          </div>

          {/* Bằng chứng hình ảnh */}
          {urls.length > 0 && (
            <div>
              <p className="text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                Ảnh bằng chứng ({urls.length} ảnh)
              </p>
              <div className="flex flex-wrap gap-2.5">
                {urls.map((url, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onPreviewImage(url)}
                    className="relative group w-24 h-24 rounded-xl overflow-hidden border border-slate-200 hover:border-orange-400 cursor-pointer bg-slate-100"
                    title="Bấm để phóng to"
                  >
                    <img
                      src={url}
                      alt={`Bằng chứng #${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity">
                      <ExternalLink className="w-4 h-4" />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Kết quả xử lý từ Admin */}
          {report.status !== 'PENDING' && (
            <div>
              <p className="text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                {isAdmin ? 'Quyết định & Ghi chú xử lý' : 'Kết quả & Phản hồi từ Quản trị viên'}
              </p>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <p className="text-slate-800 whitespace-pre-wrap">
                  {report.adminNote || 'Không có ghi chú thêm.'}
                </p>
                <div className="flex flex-wrap items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-200">
                  <span>
                    Người xử lý: <strong>{processedBy || 'Quản trị viên'}</strong>
                  </span>
                  {processedAt && (
                    <span>Thời gian: {new Date(processedAt).toLocaleString('vi-VN')}</span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 px-6 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
          <Link
            href={`/admin/support-chat?conversationId=${report.conversationId}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 transition-colors"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Mở Đoạn Chat Gốc</span>
          </Link>

          <div className="flex items-center gap-2">
            {isAdmin && report.status === 'PENDING' && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenReview(report);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-700 text-white transition-colors cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Thẩm Tra & Duyệt</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200 transition-colors cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
