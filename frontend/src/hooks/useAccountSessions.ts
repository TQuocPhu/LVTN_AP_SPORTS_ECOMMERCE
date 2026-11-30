'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { authController } from '@/controllers/auth-controller';
import { UserSessionResponse } from '@/types/auth';
import { isAuthRejectionError } from '@/services/api-client';
import { toast } from 'sonner';

export type RevokeSessionTarget =
  | { type: 'single'; session: UserSessionResponse }
  | { type: 'others' }
  | null;

/**
 * Custom Hook quản lý danh sách thiết bị đang đăng nhập và thao tác đăng xuất từ xa trên Web.
 * Tuân thủ Layer Architecture: Hooks -> Controller (FE) -> Controller (BE).
 */
export function useAccountSessions(enabled: boolean) {
  const [sessions, setSessions] = useState<UserSessionResponse[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [revoking, setRevoking] = useState<boolean>(false);
  const [confirmTarget, setConfirmTarget] = useState<RevokeSessionTarget>(null);

  // Tải danh sách phiên thiết bị đang hoạt động từ Backend
  const fetchSessions = useCallback(async () => {
    try {
      setLoading(true);
      const res = await authController.getActiveSessions();
      if (res && Array.isArray(res.data)) {
        setSessions(res.data);
      } else {
        setSessions([]);
      }
    } catch (err: any) {
      if (!isAuthRejectionError(err)) {
        toast.error(err?.message || 'Không thể tải danh sách thiết bị đăng nhập.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  // Tự động tải khi người dùng mở tab Thiết bị đăng nhập
  useEffect(() => {
    if (enabled) {
      fetchSessions();
    }
  }, [enabled, fetchSessions]);

  const otherDevicesCount = useMemo(
    () => sessions.filter((s) => !s.currentDevice).length,
    [sessions]
  );

  const openConfirmRevokeOne = useCallback((session: UserSessionResponse) => {
    if (session.currentDevice) return;
    setConfirmTarget({ type: 'single', session });
  }, []);

  const openConfirmRevokeOthers = useCallback(() => {
    if (otherDevicesCount === 0) return;
    setConfirmTarget({ type: 'others' });
  }, [otherDevicesCount]);

  const closeConfirmModal = useCallback(() => {
    if (!revoking) {
      setConfirmTarget(null);
    }
  }, [revoking]);

  // Thực thi đăng xuất 1 thiết bị cụ thể hoặc tất cả thiết bị khác
  const handleConfirmRevoke = useCallback(async () => {
    if (!confirmTarget || revoking) return;
    try {
      setRevoking(true);
      if (confirmTarget.type === 'single') {
        await authController.revokeSession(confirmTarget.session.deviceToken);
        toast.success(`Đã đăng xuất thiết bị "${confirmTarget.session.deviceName}".`);
      } else {
        await authController.revokeOtherSessions();
        toast.success('Đã đăng xuất khỏi tất cả các thiết bị khác.');
      }
      setConfirmTarget(null);
      await fetchSessions();
    } catch (err: any) {
      if (!isAuthRejectionError(err)) {
        toast.error(err?.message || 'Không thể đăng xuất thiết bị.');
      }
    } finally {
      setRevoking(false);
    }
  }, [confirmTarget, revoking, fetchSessions]);

  const formatSessionTime = useCallback((dateStr?: string) => {
    if (!dateStr) return 'Không rõ';
    return new Date(dateStr).toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }, []);

  return {
    sessions,
    loading,
    revoking,
    confirmTarget,
    otherDevicesCount,
    fetchSessions,
    openConfirmRevokeOne,
    openConfirmRevokeOthers,
    closeConfirmModal,
    handleConfirmRevoke,
    formatSessionTime,
  };
}
