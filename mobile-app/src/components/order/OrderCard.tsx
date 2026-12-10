import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Spacing, BorderRadius, Typography } from '../../config/theme';
import { Order } from '../../types';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDateVi } from '../../utils/formatDate';
import { useTheme } from '../../context/ThemeContext';

interface OrderCardProps {
  order: Order;
  badge: { label: string; bg: string; text: string };
  onPress: () => void;
  canReorder?: boolean;
  reordering?: boolean;
  onReorder?: () => void;
  canReturn?: boolean;
  returnEligibilityNote?: string | null;
  isReturnExpired?: boolean;
  returning?: boolean;
  onReturn?: () => void;
}

export const OrderCard: React.FC<OrderCardProps> = ({
  order,
  badge,
  onPress,
  canReorder = false,
  reordering = false,
  onReorder,
  canReturn = false,
  returnEligibilityNote,
  isReturnExpired = false,
  returning = false,
  onReturn,
}) => {
  const { colors } = useTheme();

  return (
    <TouchableOpacity
      style={[
        styles.card,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          shadowColor: colors.shadow,
        },
      ]}
      activeOpacity={0.85}
      onPress={onPress}
    >
      {/* Header */}
      <View style={styles.header}>
        <Text style={[styles.code, { color: colors.text }]}>#{order.orderCode}</Text>
        <View style={[styles.statusBadge, { backgroundColor: badge.bg }]}>
          <Text style={[styles.statusText, { color: badge.text }]}>{badge.label}</Text>
        </View>
      </View>

      {/* Items Summary */}
      <View style={styles.body}>
        <Text style={[styles.countText, { color: colors.textMuted }]}>
          {order.items?.length || 1} sản phẩm • Ngày đặt:{' '}
          {formatDateVi(order.createdAt)}
        </Text>
        {order.trackingCode && (
          <Text style={[styles.trackingText, { color: colors.secondary }]}>
            Mã vận đơn GHN: {order.trackingCode}
          </Text>
        )}
        {order.packVerified && (
          <View style={styles.verifiedTag}>
            <Ionicons name="checkmark-circle" size={14} color="#15803d" />
            <Text style={styles.verifiedText}>Đã quét kiểm đếm Barcode niêm phong</Text>
          </View>
        )}
        {returnEligibilityNote ? (
          <View
            style={[
              styles.returnWindowTag,
              { backgroundColor: isReturnExpired ? colors.surface2 : '#fef3c7' },
            ]}
          >
            <Ionicons
              name="time-outline"
              size={13}
              color={isReturnExpired ? colors.textMuted : '#b45309'}
            />
            <Text
              style={[
                styles.returnWindowText,
                { color: isReturnExpired ? colors.textMuted : '#92400e' },
              ]}
            >
              {returnEligibilityNote}
            </Text>
          </View>
        ) : null}
      </View>

      {/* Footer Total & Order Actions */}
      <View style={[styles.footer, { borderTopColor: colors.border }]}>
        <View>
          <Text style={[styles.totalLabel, { color: colors.textMuted }]}>Thành tiền:</Text>
          <Text style={[styles.totalPrice, { color: colors.primary }]}>
            {formatCurrency(order.finalAmount)}
          </Text>
        </View>

        <View style={styles.actionGroup}>
          {canReturn && onReturn && (
            <TouchableOpacity
              style={styles.returnBtn}
              activeOpacity={0.8}
              disabled={returning}
              onPress={onReturn}
            >
              {returning ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <>
                  <Ionicons name="return-down-back" size={14} color="#ffffff" />
                  <Text style={styles.reorderBtnText}>Trả hàng</Text>
                </>
              )}
            </TouchableOpacity>
          )}

          {canReorder && onReorder && (
            <TouchableOpacity
              style={styles.reorderBtn}
              activeOpacity={0.8}
              disabled={reordering}
              onPress={onReorder}
            >
              {reordering ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <>
                  <Ionicons name="cart-outline" size={14} color="#ffffff" />
                  <Text style={styles.reorderBtnText}>Mua lại</Text>
                </>
              )}
            </TouchableOpacity>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  code: {
    fontSize: Typography.sizes.sm,
    fontWeight: Typography.weights.black,
  },
  statusBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  statusText: {
    fontSize: Typography.sizes.xs,
    fontWeight: Typography.weights.bold,
  },
  body: {
    gap: 4,
    marginBottom: Spacing.md,
  },
  countText: {
    fontSize: Typography.sizes.xs,
  },
  trackingText: {
    fontSize: Typography.sizes.xs,
    fontWeight: Typography.weights.bold,
  },
  verifiedTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.sm,
    alignSelf: 'flex-start',
    marginTop: 2,
  },
  verifiedText: {
    fontSize: 10,
    color: '#15803d',
    fontWeight: '600',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: Spacing.sm,
    gap: Spacing.sm,
  },
  reorderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#0284c7',
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderRadius: BorderRadius.md,
    minWidth: 84,
  },
  returnBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#d97706',
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderRadius: BorderRadius.md,
    minWidth: 84,
  },
  actionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  returnWindowTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
    marginTop: 2,
  },
  returnWindowText: {
    flex: 1,
    fontSize: 10,
    fontWeight: '600',
  },
  reorderBtnText: {
    color: '#ffffff',
    fontSize: Typography.sizes.xs,
    fontWeight: Typography.weights.bold,
  },
  totalLabel: {
    fontSize: Typography.sizes.xs,
  },
  totalPrice: {
    fontSize: Typography.sizes.md,
    fontWeight: Typography.weights.black,
  },
});
