import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Spacing, Typography } from '../../config/theme';
import { useTheme } from '../../context/ThemeContext';

interface CompareFloatingBarProps {
  itemCount: number;
  namesPreview: string;
  maxItems: number;
  onOpenModal: () => void;
  onClearAll: () => void;
}

/**
 * Thanh nổi so sánh sản phẩm hiển thị gọn ở đáy màn hình Mobile khi có >= 1 sản phẩm đang chọn.
 * Tuân thủ Layer Architecture: Pure UI Component không chứa logic xử lý mảng.
 */
export const CompareFloatingBar: React.FC<CompareFloatingBarProps> = ({
  itemCount,
  namesPreview,
  maxItems,
  onOpenModal,
  onClearAll,
}) => {
  const { colors } = useTheme();

  if (itemCount === 0) return null;

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          shadowColor: colors.shadow,
        },
      ]}
    >
      <View style={styles.left}>
        <View style={[styles.iconPill, { backgroundColor: colors.primaryMuted }]}>
          <Ionicons name="git-compare-outline" size={16} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: colors.text }]}>
            Đang chọn so sánh ({itemCount}/{maxItems})
          </Text>
          <Text style={[styles.sub, { color: colors.textMuted }]} numberOfLines={1}>
            {namesPreview}
          </Text>
        </View>
      </View>

      <View style={styles.actions}>
        <TouchableOpacity
          style={[
            styles.clearBtn,
            { backgroundColor: colors.surface2, borderColor: colors.border },
          ]}
          onPress={onClearAll}
        >
          <Ionicons name="trash-outline" size={15} color="#ef4444" />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.compareBtn, { backgroundColor: colors.primary }]}
          onPress={onOpenModal}
        >
          <Text style={styles.compareBtnText}>So sánh</Text>
          <Ionicons name="arrow-forward" size={14} color="#ffffff" />
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.14,
    shadowRadius: 8,
    elevation: 5,
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  iconPill: {
    width: 34,
    height: 34,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: Typography.sizes.xs,
    fontWeight: Typography.weights.black,
  },
  sub: {
    fontSize: 10,
    marginTop: 1,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  clearBtn: {
    width: 34,
    height: 34,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    borderRadius: BorderRadius.md,
  },
  compareBtnText: {
    color: '#ffffff',
    fontSize: Typography.sizes.xs,
    fontWeight: Typography.weights.bold,
  },
});
