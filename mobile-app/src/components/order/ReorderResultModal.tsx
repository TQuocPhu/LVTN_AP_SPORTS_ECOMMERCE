import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BorderRadius, Spacing, Typography } from '../../config/theme';
import { useTheme } from '../../context/ThemeContext';

interface ReorderResultModalProps {
  visible: boolean;
  orderCode: string;
  summaryMessage?: string;
  addedItems: string[];
  adjustedItems: string[];
  skippedItems: string[];
  hasUsableCartItem: boolean;
  statusVariant: 'error' | 'warning' | 'success';
  errorMessage: string | null;
  onClose: () => void;
  onGoToCart: () => void;
}

/**
 * Modal hiển thị kết quả chi tiết từng sản phẩm sau khi bấm "Mua lại" trên Mobile App.
 * Tuân thủ Layer Architecture: Pure UI Component, trạng thái & logic tính từ hooks.
 */
export const ReorderResultModal: React.FC<ReorderResultModalProps> = ({
  visible,
  orderCode,
  summaryMessage,
  addedItems,
  adjustedItems,
  skippedItems,
  hasUsableCartItem,
  statusVariant,
  errorMessage,
  onClose,
  onGoToCart,
}) => {
  const { colors, isDarkMode: isDark } = useTheme();
  const insets = useSafeAreaInsets();

  const bottomPadding =
    Platform.OS === 'android' ? Math.max(insets.bottom, 24) : Math.max(insets.bottom, 16);

  const headerIconBg =
    statusVariant === 'error'
      ? isDark
        ? 'rgba(239, 68, 68, 0.18)'
        : '#fee2e2'
      : statusVariant === 'warning'
      ? isDark
        ? 'rgba(245, 158, 11, 0.18)'
        : '#fef3c7'
      : isDark
      ? 'rgba(16, 185, 129, 0.18)'
      : '#dcfce7';

  const headerIconColor =
    statusVariant === 'error'
      ? '#ef4444'
      : statusVariant === 'warning'
      ? '#f59e0b'
      : '#16a34a';

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.card, paddingBottom: bottomPadding },
          ]}
        >
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <View style={styles.headerLeft}>
              <View style={[styles.iconBox, { backgroundColor: headerIconBg }]}>
                <Ionicons name="cart" size={20} color={headerIconColor} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.title, { color: colors.text }]}>
                  Kết Quả Mua Lại Đơn Hàng
                </Text>
                <Text style={[styles.subtitle, { color: colors.textMuted }]} numberOfLines={1}>
                  Mã đơn: #{orderCode}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={onClose}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="close" size={24} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          {/* Body */}
          <ScrollView
            style={styles.scrollArea}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ gap: Spacing.md, paddingBottom: Spacing.md }}
          >
            {errorMessage ? (
              <View
                style={[
                  styles.sectionBox,
                  {
                    backgroundColor: isDark ? 'rgba(239, 68, 68, 0.14)' : '#fef2f2',
                    borderColor: isDark ? 'rgba(239, 68, 68, 0.35)' : '#fecaca',
                  },
                ]}
              >
                <View style={styles.sectionHeader}>
                  <Ionicons name="close-circle" size={18} color="#ef4444" />
                  <Text
                    style={[
                      styles.sectionTitle,
                      { color: isDark ? '#fca5a5' : '#b91c1c' },
                    ]}
                  >
                    Không thể mua lại đơn hàng
                  </Text>
                </View>
                <Text
                  style={[
                    styles.itemText,
                    { color: isDark ? '#fecaca' : '#991b1b' },
                  ]}
                >
                  {errorMessage}
                </Text>
              </View>
            ) : (
              <>
                <Text style={[styles.summaryText, { color: colors.text }]}>
                  {summaryMessage}
                </Text>

                {/* 1. Đã thêm thành công */}
                {addedItems.length > 0 && (
                  <View
                    style={[
                      styles.sectionBox,
                      {
                        backgroundColor: isDark ? 'rgba(16, 185, 129, 0.12)' : '#ecfdf5',
                        borderColor: isDark ? 'rgba(16, 185, 129, 0.35)' : '#a7f3d0',
                      },
                    ]}
                  >
                    <View style={styles.sectionHeader}>
                      <Ionicons name="checkmark-circle" size={18} color="#16a34a" />
                      <Text
                        style={[
                          styles.sectionTitle,
                          { color: isDark ? '#6ee7b7' : '#047857' },
                        ]}
                      >
                        Đã thêm vào giỏ hàng ({addedItems.length})
                      </Text>
                    </View>
                    {addedItems.map((item, idx) => (
                      <Text
                        key={`added-${idx}`}
                        style={[
                          styles.itemText,
                          { color: isDark ? '#d1fae5' : '#065f46' },
                        ]}
                      >
                        • {item}
                      </Text>
                    ))}
                  </View>
                )}

                {/* 2. Điều chỉnh theo tồn kho */}
                {adjustedItems.length > 0 && (
                  <View
                    style={[
                      styles.sectionBox,
                      {
                        backgroundColor: isDark ? 'rgba(245, 158, 11, 0.12)' : '#fffbeb',
                        borderColor: isDark ? 'rgba(245, 158, 11, 0.35)' : '#fde68a',
                      },
                    ]}
                  >
                    <View style={styles.sectionHeader}>
                      <Ionicons name="warning" size={18} color="#d97706" />
                      <Text
                        style={[
                          styles.sectionTitle,
                          { color: isDark ? '#fcd34d' : '#b45309' },
                        ]}
                      >
                        Điều chỉnh theo tồn kho ({adjustedItems.length})
                      </Text>
                    </View>
                    {adjustedItems.map((item, idx) => (
                      <Text
                        key={`adjusted-${idx}`}
                        style={[
                          styles.itemText,
                          { color: isDark ? '#fef3c7' : '#92400e' },
                        ]}
                      >
                        • {item}
                      </Text>
                    ))}
                  </View>
                )}

                {/* 3. Bỏ qua do hết hàng / ngừng kinh doanh */}
                {skippedItems.length > 0 && (
                  <View
                    style={[
                      styles.sectionBox,
                      {
                        backgroundColor: isDark ? 'rgba(239, 68, 68, 0.12)' : '#fef2f2',
                        borderColor: isDark ? 'rgba(239, 68, 68, 0.35)' : '#fecaca',
                      },
                    ]}
                  >
                    <View style={styles.sectionHeader}>
                      <Ionicons name="close-circle" size={18} color="#dc2626" />
                      <Text
                        style={[
                          styles.sectionTitle,
                          { color: isDark ? '#fca5a5' : '#b91c1c' },
                        ]}
                      >
                        Không thể thêm / Bỏ qua ({skippedItems.length})
                      </Text>
                    </View>
                    {skippedItems.map((item, idx) => (
                      <Text
                        key={`skipped-${idx}`}
                        style={[
                          styles.itemText,
                          { color: isDark ? '#fecaca' : '#991b1b' },
                        ]}
                      >
                        • {item}
                      </Text>
                    ))}
                  </View>
                )}
              </>
            )}
          </ScrollView>

          {/* Footer Actions */}
          <View style={[styles.actionsRow, { borderTopColor: colors.border }]}>
            <TouchableOpacity
              style={[
                styles.btnClose,
                { backgroundColor: colors.surface2, borderColor: colors.border },
              ]}
              onPress={onClose}
            >
              <Text style={[styles.btnCloseText, { color: colors.textSecondary }]}>
                Đóng
              </Text>
            </TouchableOpacity>

            {hasUsableCartItem && !errorMessage && (
              <TouchableOpacity
                style={[styles.btnGoCart, { backgroundColor: colors.primary }]}
                onPress={onGoToCart}
              >
                <Ionicons name="cart-outline" size={18} color="#ffffff" />
                <Text style={styles.btnGoCartText}>Xem Giỏ Hàng</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: BorderRadius.xxl,
    borderTopRightRadius: BorderRadius.xxl,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
    maxHeight: '82%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: Spacing.sm,
    borderBottomWidth: 1,
    marginBottom: Spacing.md,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
    marginRight: Spacing.sm,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: Typography.sizes.md,
    fontWeight: Typography.weights.bold,
  },
  subtitle: {
    fontSize: 11,
    marginTop: 2,
  },
  scrollArea: {
    maxHeight: 380,
  },
  summaryText: {
    fontSize: Typography.sizes.sm,
    fontWeight: Typography.weights.semibold,
    lineHeight: 20,
  },
  sectionBox: {
    borderWidth: 1,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    gap: 6,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  sectionTitle: {
    fontSize: Typography.sizes.xs,
    fontWeight: Typography.weights.black,
    textTransform: 'uppercase',
  },
  itemText: {
    fontSize: Typography.sizes.xs,
    lineHeight: 18,
    fontWeight: '500',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    borderTopWidth: 1,
    paddingTop: Spacing.md,
    marginTop: Spacing.xs,
  },
  btnClose: {
    flex: 1,
    borderWidth: 1,
    borderRadius: BorderRadius.lg,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnCloseText: {
    fontSize: Typography.sizes.sm,
    fontWeight: Typography.weights.bold,
  },
  btnGoCart: {
    flex: 1.6,
    flexDirection: 'row',
    borderRadius: BorderRadius.lg,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  btnGoCartText: {
    color: '#ffffff',
    fontSize: Typography.sizes.sm,
    fontWeight: Typography.weights.bold,
  },
});
