import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { Header } from '../../components/common/Header';
import { BorderRadius, Spacing, Typography } from '../../config/theme';
import { useTheme } from '../../context/ThemeContext';
import { useDeviceSessions } from '../../hooks/useDeviceSessions';

/**
 * Màn hình Quản Lý Thiết Bị & Phiên Đăng Nhập trên Mobile App.
 * Thuần UI (không chứa useState / useEffect), hỗ trợ đầy đủ Dark / Light Mode.
 */
export const DeviceSessionsScreen: React.FC = () => {
  const navigation = useNavigation();
  const { colors, isDarkMode } = useTheme();
  const {
    sessions,
    loading,
    revoking,
    otherDevicesCount,
    fetchSessions,
    handleRevokeOne,
    handleRevokeOthers,
    formatSessionTime,
  } = useDeviceSessions();

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Header
        title="Thiết Bị Đăng Nhập"
        showBack
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={fetchSessions}
            tintColor={colors.primary}
          />
        }
      >
        {/* Banner tổng quan thiết bị */}
        <View
          style={[
            styles.summaryCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          <View style={styles.summaryRow}>
            <View
              style={[
                styles.summaryIconBox,
                { backgroundColor: isDarkMode ? 'rgba(249, 115, 22, 0.18)' : '#ffedd5' },
              ]}
            >
              <Ionicons name="shield-checkmark" size={22} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.summaryTitle, { color: colors.text }]}>
                Đang hoạt động: {sessions.length} / 3 thiết bị
              </Text>
              <Text style={[styles.summarySubtitle, { color: colors.textMuted }]}>
                Bạn có thể kiểm tra và đăng xuất từ xa bất kỳ thiết bị nào không nhận ra.
              </Text>
            </View>
          </View>

          {otherDevicesCount > 0 && (
            <TouchableOpacity
              style={[
                styles.revokeAllBtn,
                {
                  backgroundColor: isDarkMode ? 'rgba(239, 68, 68, 0.16)' : '#fee2e2',
                  borderColor: isDarkMode ? 'rgba(239, 68, 68, 0.45)' : '#fca5a5',
                },
              ]}
              activeOpacity={0.8}
              disabled={revoking}
              onPress={handleRevokeOthers}
            >
              <Ionicons name="log-out-outline" size={16} color={colors.error} />
              <Text style={[styles.revokeAllText, { color: colors.error }]}>
                Đăng xuất tất cả {otherDevicesCount} thiết bị khác
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Danh sách các phiên thiết bị */}
        {loading && sessions.length === 0 ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={[styles.loadingText, { color: colors.textMuted }]}>
              Đang tải danh sách thiết bị...
            </Text>
          </View>
        ) : sessions.length === 0 ? (
          <View
            style={[
              styles.emptyBox,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={{ color: colors.textMuted, fontSize: Typography.sizes.sm }}>
              Chưa ghi nhận phiên thiết bị nào đang hoạt động.
            </Text>
          </View>
        ) : (
          sessions.map((session) => {
            const isWeb = (session.osType || '').toUpperCase() === 'WEB';
            return (
              <View
                key={session.deviceToken}
                style={[
                  styles.sessionCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: session.currentDevice ? colors.success : colors.border,
                  },
                ]}
              >
                <View style={styles.sessionTopRow}>
                  <View
                    style={[
                      styles.deviceIconBox,
                      {
                        backgroundColor: session.currentDevice
                          ? isDarkMode
                            ? 'rgba(16, 185, 129, 0.18)'
                            : '#d1fae5'
                          : isDarkMode
                          ? 'rgba(249, 115, 22, 0.15)'
                          : '#fff7ed',
                      },
                    ]}
                  >
                    <Ionicons
                      name={isWeb ? 'desktop-outline' : 'phone-portrait-outline'}
                      size={20}
                      color={session.currentDevice ? colors.success : colors.primary}
                    />
                  </View>

                  <View style={{ flex: 1 }}>
                    <View style={styles.nameRow}>
                      <Text style={[styles.deviceName, { color: colors.text }]} numberOfLines={1}>
                        {session.deviceName || (isWeb ? 'Trình duyệt Web' : 'Ứng dụng Mobile')}
                      </Text>
                      <View
                        style={[
                          styles.osBadge,
                          { backgroundColor: colors.surface2 },
                        ]}
                      >
                        <Text style={[styles.osBadgeText, { color: colors.textSecondary }]}>
                          {session.osType || 'WEB'}
                        </Text>
                      </View>
                    </View>

                    {session.currentDevice && (
                      <View
                        style={[
                          styles.currentBadge,
                          {
                            backgroundColor: isDarkMode
                              ? 'rgba(16, 185, 129, 0.18)'
                              : '#d1fae5',
                          },
                        ]}
                      >
                        <Text style={[styles.currentBadgeText, { color: colors.success }]}>
                          Thiết bị hiện tại
                        </Text>
                      </View>
                    )}
                  </View>
                </View>

                <View style={[styles.metaBlock, { borderTopColor: colors.border }]}>
                  <Text style={[styles.metaText, { color: colors.textMuted }]}>
                    Địa chỉ IP: <Text style={{ color: colors.text }}>{session.lastIp || 'Không rõ'}</Text>
                  </Text>
                  <Text style={[styles.metaText, { color: colors.textMuted }]}>
                    Hoạt động gần nhất:{' '}
                    <Text style={{ color: colors.text }}>{formatSessionTime(session.lastActiveAt)}</Text>
                  </Text>
                  <Text style={[styles.metaText, { color: colors.textMuted }]}>
                    Đăng nhập lần đầu:{' '}
                    <Text style={{ color: colors.text }}>{formatSessionTime(session.createdAt)}</Text>
                  </Text>
                </View>

                {!session.currentDevice && (
                  <TouchableOpacity
                    style={[
                      styles.revokeOneBtn,
                      {
                        borderColor: isDarkMode ? 'rgba(239, 68, 68, 0.5)' : '#fca5a5',
                        backgroundColor: isDarkMode ? 'rgba(239, 68, 68, 0.12)' : '#fff5f5',
                      },
                    ]}
                    activeOpacity={0.8}
                    disabled={revoking}
                    onPress={() => handleRevokeOne(session)}
                  >
                    <Ionicons name="log-out-outline" size={16} color={colors.error} />
                    <Text style={[styles.revokeOneText, { color: colors.error }]}>
                      Đăng xuất thiết bị này
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.md,
    gap: Spacing.md,
    paddingBottom: Spacing.xl * 2,
  },
  summaryCard: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    gap: Spacing.md,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  summaryIconBox: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryTitle: {
    fontSize: Typography.sizes.md,
    fontWeight: '800',
  },
  summarySubtitle: {
    fontSize: Typography.sizes.xs,
    marginTop: 2,
    lineHeight: 17,
  },
  revokeAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  revokeAllText: {
    fontSize: Typography.sizes.xs,
    fontWeight: '700',
  },
  loadingBox: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: 10,
  },
  loadingText: {
    fontSize: Typography.sizes.sm,
  },
  emptyBox: {
    padding: Spacing.xl,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    alignItems: 'center',
  },
  sessionCard: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  sessionTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  deviceIconBox: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  deviceName: {
    fontSize: Typography.sizes.sm,
    fontWeight: '800',
    flexShrink: 1,
  },
  osBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  osBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  currentBadge: {
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  currentBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  metaBlock: {
    borderTopWidth: 1,
    paddingTop: Spacing.sm,
    gap: 4,
  },
  metaText: {
    fontSize: Typography.sizes.xs,
  },
  revokeOneBtn: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  revokeOneText: {
    fontSize: Typography.sizes.xs,
    fontWeight: '700',
  },
});
