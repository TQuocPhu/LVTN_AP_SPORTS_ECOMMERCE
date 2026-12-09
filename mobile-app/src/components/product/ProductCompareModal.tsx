import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Image,
  StyleSheet,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BorderRadius, Spacing, Typography } from '../../config/theme';
import { useTheme } from '../../context/ThemeContext';
import {
  MobileCompareDisplayItem,
  MobileCompareSpecRow,
} from '../../hooks/useProductCompare';

interface ProductCompareModalProps {
  visible: boolean;
  items: MobileCompareDisplayItem[];
  loadingDetails: boolean;
  specRows: MobileCompareSpecRow[];
  onRemoveItem: (id: number) => void;
  onClearAll: () => void;
  onSelectProduct: (item: MobileCompareDisplayItem) => void;
  onClose: () => void;
}

/**
 * Modal bảng đối chiếu thông số kỹ thuật tối đa 3 sản phẩm trên Mobile App (hỗ trợ Dark/Light).
 * Tuân thủ Layer Architecture: Pure UI Component, toàn bộ xử lý & chuẩn hóa dữ liệu nằm trong useProductCompare.
 */
export const ProductCompareModal: React.FC<ProductCompareModalProps> = ({
  visible,
  items,
  loadingDetails,
  specRows,
  onRemoveItem,
  onClearAll,
  onSelectProduct,
  onClose,
}) => {
  const { colors, isDarkMode } = useTheme();
  const insets = useSafeAreaInsets();

  const bottomPad =
    Platform.OS === 'android' ? Math.max(insets.bottom, 20) : Math.max(insets.bottom, 16);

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
            { backgroundColor: colors.card, paddingBottom: bottomPad },
          ]}
        >
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <View style={styles.headerLeft}>
              <View style={[styles.iconBox, { backgroundColor: colors.primaryMuted }]}>
                <Ionicons name="git-compare-outline" size={20} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.title, { color: colors.text }]}>
                  So Sánh Sản Phẩm ({items.length}/3)
                </Text>
                <Text style={[styles.subtitle, { color: colors.textMuted }]}>
                  Vuốt ngang để xem chi tiết thông số từng sản phẩm
                </Text>
              </View>
            </View>
            <View style={styles.headerActions}>
              {items.length > 0 && (
                <TouchableOpacity onPress={onClearAll} style={styles.clearAllBtn}>
                  <Text style={styles.clearAllText}>Xóa hết</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                onPress={onClose}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close" size={24} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
          </View>

          {loadingDetails && (
            <View
              style={[
                styles.loadingBanner,
                {
                  backgroundColor: isDarkMode ? 'rgba(249,115,22,0.12)' : '#fff7ed',
                  borderColor: isDarkMode ? 'rgba(249,115,22,0.35)' : '#fed7aa',
                },
              ]}
            >
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={[styles.loadingBannerText, { color: colors.primary }]}>
                Đang tải thông số kỹ thuật chi tiết...
              </Text>
            </View>
          )}

          {items.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                Chưa có sản phẩm nào trong danh sách so sánh.
              </Text>
            </View>
          ) : (
            <ScrollView style={styles.verticalScroll} showsVerticalScrollIndicator={false}>
              <ScrollView horizontal showsHorizontalScrollIndicator>
                <View>
                  {/* Header Products Row */}
                  <View style={[styles.tableRow, { borderBottomColor: colors.border }]}>
                    <View
                      style={[
                        styles.labelCol,
                        { backgroundColor: colors.surface2, borderRightColor: colors.border },
                      ]}
                    >
                      <Text style={[styles.labelHeadText, { color: colors.textMuted }]}>
                        TIÊU CHÍ
                      </Text>
                    </View>

                    {items.map((item) => (
                      <View
                        key={`head-${item.id}`}
                        style={[
                          styles.productCol,
                          { borderRightColor: colors.border },
                        ]}
                      >
                        <TouchableOpacity
                          style={[styles.removePill, { backgroundColor: colors.surface2 }]}
                          onPress={() => onRemoveItem(item.id)}
                        >
                          <Ionicons name="close" size={14} color={colors.textMuted} />
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={styles.productHeadTap}
                          onPress={() => onSelectProduct(item)}
                        >
                          {item.thumbnail ? (
                            <Image
                              source={{ uri: item.thumbnail }}
                              style={[styles.thumb, { backgroundColor: colors.slate100 }]}
                              resizeMode="cover"
                            />
                          ) : (
                            <View
                              style={[
                                styles.thumb,
                                {
                                  backgroundColor: colors.slate100,
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                },
                              ]}
                            >
                              <Ionicons name="football-outline" size={24} color={colors.textMuted} />
                            </View>
                          )}
                          <Text
                            style={[styles.prodName, { color: colors.text }]}
                            numberOfLines={2}
                          >
                            {item.name}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>

                  {/* Row: Giá bán */}
                  <View style={[styles.tableRow, { borderBottomColor: colors.border }]}>
                    <View
                      style={[
                        styles.labelCol,
                        { backgroundColor: colors.surface2, borderRightColor: colors.border },
                      ]}
                    >
                      <Text style={[styles.rowLabel, { color: colors.textSecondary }]}>
                        Giá bán
                      </Text>
                    </View>
                    {items.map((item) => (
                      <View
                        key={`price-${item.id}`}
                        style={[styles.valueCol, { borderRightColor: colors.border }]}
                      >
                        <Text style={[styles.priceVal, { color: colors.primary }]}>
                          {item.formattedPrice}
                        </Text>
                        {item.formattedOriginalPrice ? (
                          <Text style={[styles.oldPriceVal, { color: colors.textMuted }]}>
                            {item.formattedOriginalPrice}
                          </Text>
                        ) : null}
                      </View>
                    ))}
                  </View>

                  {/* Row: Đánh giá */}
                  <View style={[styles.tableRow, { borderBottomColor: colors.border }]}>
                    <View
                      style={[
                        styles.labelCol,
                        { backgroundColor: colors.surface2, borderRightColor: colors.border },
                      ]}
                    >
                      <Text style={[styles.rowLabel, { color: colors.textSecondary }]}>
                        Đánh giá
                      </Text>
                    </View>
                    {items.map((item) => (
                      <View
                        key={`rate-${item.id}`}
                        style={[styles.valueCol, { borderRightColor: colors.border }]}
                      >
                        <View style={styles.ratingInline}>
                          <Ionicons name="star" size={13} color="#f59e0b" />
                          <Text style={[styles.rowVal, { color: colors.text }]}>
                            {item.ratingLabel}
                          </Text>
                        </View>
                      </View>
                    ))}
                  </View>

                  {/* Row: Thương hiệu / Danh mục */}
                  <View style={[styles.tableRow, { borderBottomColor: colors.border }]}>
                    <View
                      style={[
                        styles.labelCol,
                        { backgroundColor: colors.surface2, borderRightColor: colors.border },
                      ]}
                    >
                      <Text style={[styles.rowLabel, { color: colors.textSecondary }]}>
                        Danh mục / Hãng
                      </Text>
                    </View>
                    {items.map((item) => (
                      <View
                        key={`cat-${item.id}`}
                        style={[styles.valueCol, { borderRightColor: colors.border }]}
                      >
                        <Text style={[styles.rowVal, { color: colors.text }]}>
                          {item.brandCategoryLabel}
                        </Text>
                      </View>
                    ))}
                  </View>

                  {/* Row: Tồn kho & Trọng lượng */}
                  <View style={[styles.tableRow, { borderBottomColor: colors.border }]}>
                    <View
                      style={[
                        styles.labelCol,
                        { backgroundColor: colors.surface2, borderRightColor: colors.border },
                      ]}
                    >
                      <Text style={[styles.rowLabel, { color: colors.textSecondary }]}>
                        Kho biến thể
                      </Text>
                    </View>
                    {items.map((item) => (
                      <View
                        key={`stock-${item.id}`}
                        style={[styles.valueCol, { borderRightColor: colors.border }]}
                      >
                        <Text
                          style={[
                            styles.rowVal,
                            {
                              color: item.hasVariants
                                ? item.inStock
                                  ? '#16a34a'
                                  : '#ef4444'
                                : colors.textMuted,
                              fontWeight: item.hasVariants ? '700' : '500',
                            },
                          ]}
                        >
                          {item.stockLabel}
                        </Text>
                      </View>
                    ))}
                  </View>

                  <View style={[styles.tableRow, { borderBottomColor: colors.border }]}>
                    <View
                      style={[
                        styles.labelCol,
                        { backgroundColor: colors.surface2, borderRightColor: colors.border },
                      ]}
                    >
                      <Text style={[styles.rowLabel, { color: colors.textSecondary }]}>
                        Trọng lượng
                      </Text>
                    </View>
                    {items.map((item) => (
                      <View
                        key={`weight-${item.id}`}
                        style={[styles.valueCol, { borderRightColor: colors.border }]}
                      >
                        <Text style={[styles.rowVal, { color: colors.text }]}>
                          {item.weightLabel}
                        </Text>
                      </View>
                    ))}
                  </View>

                  {/* Row: Màu sắc & Size */}
                  <View style={[styles.tableRow, { borderBottomColor: colors.border }]}>
                    <View
                      style={[
                        styles.labelCol,
                        { backgroundColor: colors.surface2, borderRightColor: colors.border },
                      ]}
                    >
                      <Text style={[styles.rowLabel, { color: colors.textSecondary }]}>
                        Màu sắc
                      </Text>
                    </View>
                    {items.map((item) => (
                      <View
                        key={`color-${item.id}`}
                        style={[styles.valueCol, { borderRightColor: colors.border }]}
                      >
                        <Text style={[styles.rowVal, { color: colors.text }]}>
                          {item.colorsLabel}
                        </Text>
                      </View>
                    ))}
                  </View>

                  <View style={[styles.tableRow, { borderBottomColor: colors.border }]}>
                    <View
                      style={[
                        styles.labelCol,
                        { backgroundColor: colors.surface2, borderRightColor: colors.border },
                      ]}
                    >
                      <Text style={[styles.rowLabel, { color: colors.textSecondary }]}>
                        Kích thước
                      </Text>
                    </View>
                    {items.map((item) => (
                      <View
                        key={`size-${item.id}`}
                        style={[styles.valueCol, { borderRightColor: colors.border }]}
                      >
                        <Text style={[styles.rowVal, { color: colors.text }]}>
                          {item.sizesLabel}
                        </Text>
                      </View>
                    ))}
                  </View>

                  {/* Dynamic Specifications Rows */}
                  {specRows.map((row) => (
                    <View
                      key={`spec-${row.key}`}
                      style={[
                        styles.tableRow,
                        {
                          borderBottomColor: colors.border,
                          backgroundColor: row.hasDifference
                            ? isDarkMode
                              ? 'rgba(245, 158, 11, 0.08)'
                              : '#fffbeb'
                            : undefined,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.labelCol,
                          { backgroundColor: colors.surface2, borderRightColor: colors.border },
                        ]}
                      >
                        <Text style={[styles.rowLabel, { color: colors.textSecondary }]}>
                          {row.key}
                        </Text>
                      </View>
                      {row.values.map((cell) => (
                        <View
                          key={`spec-${row.key}-${cell.productId}`}
                          style={[styles.valueCol, { borderRightColor: colors.border }]}
                        >
                          <Text style={[styles.rowVal, { color: colors.text }]}>
                            {cell.value}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ))}
                </View>
              </ScrollView>
            </ScrollView>
          )}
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
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.lg,
    maxHeight: '88%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: Spacing.sm,
    borderBottomWidth: 1,
    marginBottom: Spacing.sm,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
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
  clearAllBtn: {
    paddingHorizontal: Spacing.xs,
    paddingVertical: 4,
  },
  clearAllText: {
    fontSize: Typography.sizes.xs,
    fontWeight: Typography.weights.bold,
    color: '#ef4444',
  },
  loadingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginBottom: Spacing.sm,
  },
  loadingBannerText: {
    fontSize: 11,
    fontWeight: '700',
  },
  emptyBox: {
    paddingVertical: Spacing.xxxl,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: Typography.sizes.sm,
  },
  verticalScroll: {
    maxHeight: 520,
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
  },
  labelCol: {
    width: 110,
    padding: Spacing.sm,
    justifyContent: 'center',
    borderRightWidth: 1,
  },
  labelHeadText: {
    fontSize: 10,
    fontWeight: Typography.weights.black,
    letterSpacing: 0.4,
  },
  productCol: {
    width: 150,
    padding: Spacing.sm,
    borderRightWidth: 1,
    position: 'relative',
  },
  removePill: {
    position: 'absolute',
    top: 6,
    right: 6,
    zIndex: 2,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  productHeadTap: {
    alignItems: 'center',
    gap: 6,
  },
  thumb: {
    width: 68,
    height: 68,
    borderRadius: BorderRadius.md,
  },
  prodName: {
    fontSize: 11,
    fontWeight: Typography.weights.bold,
    textAlign: 'center',
    lineHeight: 15,
  },
  valueCol: {
    width: 150,
    padding: Spacing.sm,
    justifyContent: 'center',
    alignItems: 'center',
    borderRightWidth: 1,
  },
  rowLabel: {
    fontSize: 11,
    fontWeight: Typography.weights.bold,
  },
  rowVal: {
    fontSize: 11,
    textAlign: 'center',
  },
  priceVal: {
    fontSize: 13,
    fontWeight: Typography.weights.black,
  },
  oldPriceVal: {
    fontSize: 10,
    textDecorationLine: 'line-through',
  },
  ratingInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
});
