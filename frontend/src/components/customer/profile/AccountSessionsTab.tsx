'use client';

import React from 'react';
import {
  Monitor,
  Smartphone,
  ShieldCheck,
  RefreshCw,
  LogOut,
  MapPin,
  Clock,
  AlertTriangle,
  Loader2,
  X,
} from 'lucide-react';
import { UserSessionResponse } from '@/types/auth';
import { RevokeSessionTarget } from '@/hooks/useAccountSessions';

interface AccountSessionsTabProps {
  sessions: UserSessionResponse[];
  loading: boolean;
  revoking: boolean;
  confirmTarget: RevokeSessionTarget;
  otherDevicesCount: number;
  onRefresh: () => void;
  onRequestRevokeOne: (session: UserSessionResponse) => void;
  onRequestRevokeOthers: () => void;
  onCloseConfirm: () => void;
  onConfirmRevoke: () => void;
  formatSessionTime: (dateStr?: string) => string;
}

/**
 * Tab Quản Lý Thiết Bị & Phiên Đăng Nhập của khách hàng (/profile).
 * Thuần UI Component (không dùng useState / useEffect), hỗ trợ đầy đủ Dark / Light Mode.
 */
export default function AccountSessionsTab({
  sessions,
  loading,
  revoking,
  confirmTarget,
  otherDevicesCount,
  onRefresh,
  onRequestRevokeOne,
  onRequestRevokeOthers,
  onCloseConfirm,
  onConfirmRevoke,
  formatSessionTime,
}: AccountSessionsTabProps) {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-6 sm:p-8 space-y-6">
      {/* Header & Nút hành động */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-orange-500" />
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
              Thiết Bị & Phiên Đăng Nhập
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tài khoản hỗ trợ đăng nhập đồng thời tối đa <strong className="text-slate-700 dark:text-slate-200">3 thiết bị</strong>. Hiện đang hoạt động:{' '}
            <strong className="text-orange-600 dark:text-orange-400">{sessions.length}/3 thiết bị</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>

          {otherDevicesCount > 0 && (
            <button
              type="button"
              onClick={onRequestRevokeOthers}
              disabled={revoking}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-600 dark:text-rose-400 transition-colors cursor-pointer disabled:opacity-60"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Đăng xuất tất cả thiết bị khác</span>
            </button>
          )}
        </div>
      </div>

      {/* Danh sách thiết bị */}
      {loading && sessions.length === 0 ? (
        <div className="py-14 text-center space-y-3 text-slate-400">
          <Loader2 className="w-7 h-7 animate-spin text-orange-500 mx-auto" />
          <p className="text-xs font-medium">Đang tải danh sách thiết bị đang đăng nhập...</p>
        </div>
      ) : sessions.length === 0 ? (
        <div className="py-12 text-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-xs">
          Chưa ghi nhận phiên thiết bị nào đang hoạt động.
        </div>
      ) : (
        <div className="space-y-3.5">
          {sessions.map((session) => {
            const isMobileOs =
              session.osType?.toUpperCase() !== 'WEB' &&
              ['ANDROID', 'IOS', 'MOBILE'].includes((session.osType || '').toUpperCase());

            return (
              <div
                key={session.deviceToken}
                className={`p-4 sm:p-5 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  session.currentDevice
                    ? 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/70'
                    : 'bg-slate-50/70 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800 hover:border-orange-300 dark:hover:border-orange-700/60'
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                      session.currentDevice
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-orange-500/10 text-orange-600 dark:text-orange-400'
                    }`}
                  >
                    {isMobileOs ? (
                      <Smartphone className="w-5 h-5" />
                    ) : (
                      <Monitor className="w-5 h-5" />
                    )}
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                        {session.deviceName || (isMobileOs ? 'Ứng dụng Mobile' : 'Trình duyệt Web')}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                        {session.osType || 'WEB'}
                      </span>
                      {session.currentDevice && (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-700">
                          Thiết bị hiện tại
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        IP: <strong className="text-slate-700 dark:text-slate-300">{session.lastIp || 'Không rõ'}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        Hoạt động gần nhất:{' '}
                        <strong className="text-slate-700 dark:text-slate-300">
                          {formatSessionTime(session.lastActiveAt)}
                        </strong>
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-400 dark:text-slate-500">
                      Đăng nhập lần đầu: {formatSessionTime(session.createdAt)}
                    </div>
                  </div>
                </div>

                {/* Nút đăng xuất thiết bị khác */}
                <div className="shrink-0 flex items-center justify-end">
                  {session.currentDevice ? (
                    <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 px-3 py-1.5 rounded-xl bg-emerald-100/70 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-800">
                      Đang sử dụng
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onRequestRevokeOne(session)}
                      disabled={revoking}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-800/80 bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-xs font-bold text-rose-600 dark:text-rose-400 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Đăng xuất thiết bị</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal xác nhận đăng xuất thiết bị từ xa */}
      {confirmTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Xác Nhận Đăng Xuất Từ Xa
                </h3>
              </div>
              <button
                type="button"
                onClick={onCloseConfirm}
                disabled={revoking}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 text-xs text-slate-600 dark:text-slate-300 space-y-2 leading-relaxed">
              {confirmTarget.type === 'single' ? (
                <p>
                  Bạn có chắc muốn đăng xuất tài khoản khỏi thiết bị{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {confirmTarget.session.deviceName}
                  </strong>{' '}
                  (IP: {confirmTarget.session.lastIp || 'Không rõ'})? Thiết bị đó sẽ bị ngắt phiên ngay lập tức và phải đăng nhập lại.
                </p>
              ) : (
                <p>
                  Bạn có chắc muốn đăng xuất khỏi{' '}
                  <strong className="text-slate-900 dark:text-white">
                    tất cả {otherDevicesCount} thiết bị khác
                  </strong>
                  ? Phiên đăng nhập trên thiết bị hiện tại vẫn được giữ nguyên.
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={onCloseConfirm}
                disabled={revoking}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={onConfirmRevoke}
                disabled={revoking}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
              >
                {revoking && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Xác nhận đăng xuất</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
