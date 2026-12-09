import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Spacing, Typography } from '../../config/theme';
import { useTheme } from '../../context/ThemeContext';

interface RecentSearchDropdownProps {
  visible: boolean;
  items: string[];
  onSelectKeyword: (term: string) => void;
  onRemoveKeyword: (term: string) => void;
  onClearAll: () => void;
  onClose: () => void;
}

/**
 * Component hiển thị danh sách từ khóa tìm kiếm gần đây kiểu Google ngay dưới ô tìm kiếm trên Mobile App.
 * Tuân thủ Layer Architecture & đồng bộ Dark/Light mode thông qua ThemeContext.
 */
export const RecentSearchDropdown: React.FC<RecentSearchDropdownProps> = ({
  visible,
  items,
  onSelectKeyword,
  onRemoveKeyword,
  onClearAll,
  onClose,
}) => {
  const { colors } = useTheme();

  if (!visible || items.length === 0) {
    return null;
  }

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          shadowColor: colors.shadow,
        },
      ]}
    >
      {/* Header Row */}
      <View
        style={[
          styles.headerRow,
          { borderBottomColor: colors.border, backgroundColor: colors.surface2 },
        ]}
      >
        <Text style={[styles.headerTitle, { color: colors.textMuted }]}>
          TÌM KIẾM GẦN ĐÂY
        </Text>
        <View style={styles.headerActions}>
          <TouchableOpacity onPress={onClearAll} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={styles.clearAllText}>Xóa tất cả</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={onClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={[styles.closeText, { color: colors.textMuted }]}>Thu gọn</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Keyword Rows */}
      <ScrollView
        style={styles.listScroll}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
      >
        {items.map((term, index) => (
          <View
            key={term}
            style={[
              styles.rowItem,
              index < items.length - 1 && {
                borderBottomWidth: 1,
                borderBottomColor: colors.border,
              },
            ]}
          >
            <TouchableOpacity
              style={styles.termBtn}
              activeOpacity={0.7}
              onPress={() => onSelectKeyword(term)}
            >
              <Ionicons name="time-outline" size={16} color={colors.textMuted} />
              <Text style={[styles.termText, { color: colors.text }]} numberOfLines={1}>
                {term}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.removeBtn}
              onPress={() => onRemoveKeyword(term)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityLabel={`Xóa từ khóa ${term}`}
            >
              <Ionicons name="close" size={16} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
        ))}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginTop: Spacing.xs,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 4,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 2,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 10,
    fontWeight: Typography.weights.black,
    letterSpacing: 0.5,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  clearAllText: {
    fontSize: 11,
    fontWeight: Typography.weights.bold,
    color: '#ef4444',
  },
  closeText: {
    fontSize: 11,
    fontWeight: Typography.weights.semibold,
  },
  listScroll: {
    maxHeight: 220,
  },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    gap: Spacing.sm,
  },
  termBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  termText: {
    flex: 1,
    fontSize: Typography.sizes.xs,
    fontWeight: Typography.weights.medium,
  },
  removeBtn: {
    padding: 4,
    borderRadius: BorderRadius.full,
  },
});
