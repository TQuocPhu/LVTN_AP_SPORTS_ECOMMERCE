import { useCallback, useEffect, useMemo, useState } from 'react';
import { authController } from '../controllers/auth-controller';
import { UserSession } from '../types';
import { appAlert } from '../context/AlertContext';

/**
 * Custom Hook quản lý danh sách thiết bị đang đăng nhập và đăng xuất từ xa trên Mobile App.
 * Tuân thủ Layer Architecture: Screen -> Hook -> Controller (FE) -> Controller (BE).
 */
export function useDeviceSessions() {
  const [sessions, setSessions] = useState<UserSession[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [revoking, setRevoking] = useState<boolean>(false);

  const fetchSessions = useCallback(async () => {
    try {
      setLoading(true);
      const res = await authController.getActiveSessions();
      setSessions(Array.isArray(res.data) ? res.data : []);
    } catch (err: any) {
      if (err?.response?.status !== 401) {
        appAlert('Lỗi', err?.response?.data?.message || 'Không thể tải danh sách thiết bị đăng nhập.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  const otherDevicesCount = useMemo(
    () => sessions.filter((s) => !s.currentDevice).length,
    [sessions]
  );

  /**
   * Xác nhận và đăng xuất 1 thiết bị khác bất kỳ
   */
  const handleRevokeOne = useCallback(
    (session: UserSession) => {
      if (session.currentDevice || revoking) return;
      appAlert(
        'Đăng xuất thiết bị',
        `Bạn có chắc muốn đăng xuất tài khoản khỏi "${session.deviceName}" (IP: ${session.lastIp || 'Không rõ'})? Thiết bị này sẽ bị ngắt phiên ngay lập tức.`,
        [
          { text: 'Hủy', style: 'cancel' },
          {
            text: 'Đăng xuất',
            style: 'destructive',
            onPress: async () => {
              try {
                setRevoking(true);
                await authController.revokeSession(session.deviceToken);
                appAlert('Thành công', `Đã đăng xuất thiết bị "${session.deviceName}".`);
                await fetchSessions();
              } catch (err: any) {
                appAlert(
                  'Lỗi',
                  err?.response?.data?.message || 'Không thể đăng xuất thiết bị này.'
                );
              } finally {
                setRevoking(false);
              }
            },
          },
        ]
      );
    },
    [revoking, fetchSessions]
  );

  /**
   * Xác nhận và đăng xuất khỏi tất cả các thiết bị khác (giữ lại thiết bị hiện tại)
   */
  const handleRevokeOthers = useCallback(() => {
    if (otherDevicesCount === 0 || revoking) return;
    appAlert(
      'Đăng xuất tất cả thiết bị khác',
      `Bạn có chắc muốn đăng xuất khỏi toàn bộ ${otherDevicesCount} thiết bị khác? Phiên đăng nhập trên điện thoại này vẫn được giữ nguyên.`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xác nhận',
          style: 'destructive',
          onPress: async () => {
            try {
              setRevoking(true);
              await authController.revokeOtherSessions();
              appAlert('Thành công', 'Đã đăng xuất khỏi tất cả các thiết bị khác.');
              await fetchSessions();
            } catch (err: any) {
              appAlert(
                'Lỗi',
                err?.response?.data?.message || 'Không thể đăng xuất các thiết bị khác.'
              );
            } finally {
              setRevoking(false);
            }
          },
        },
      ]
    );
  }, [otherDevicesCount, revoking, fetchSessions]);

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
    otherDevicesCount,
    fetchSessions,
    handleRevokeOne,
    handleRevokeOthers,
    formatSessionTime,
  };
}
