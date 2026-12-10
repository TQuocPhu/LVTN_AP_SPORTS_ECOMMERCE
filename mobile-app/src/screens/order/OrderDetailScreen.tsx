import React from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../navigation/types';
import { Colors, Spacing, BorderRadius, Typography } from '../../config/theme';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDateTimeVi } from '../../utils/formatDate';
import { Header } from '../../components/common/Header';
import { useOrderDetail } from '../../hooks/useOrderDetail';
import { OrderDetailItems } from '../../components/order/OrderDetailItems';
import { DeliveryTrackingMap } from '../../components/order/DeliveryTrackingMap';
import { DeliveryReviewModal } from '../../components/order/DeliveryReviewModal';
import { ReorderResultModal } from '../../components/order/ReorderResultModal';
import { ReturnOrderModal } from '../../components/order/ReturnOrderModal';
import { useTheme } from '../../context/ThemeContext';

export const OrderDetailScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'OrderDetail'>>();
  const orderIdentifier = route.params.orderCode || String(route.params.orderId);
  const { colors } = useTheme();

  const {
    order,
    loading,
    actionLoading,
    reordering,
    reorderModalState,
    isMapInteracting,
    setIsMapInteracting,
    isDeliveryReviewModalOpen,
    setIsDeliveryReviewModalOpen,
    handleDeliveryReviewSubmitted,
    canReview,
    canComplete,
    canCancel,
    canReorder,
    canReturn,
    returnEligibility,
    returnModalVisible,
    returnReason,
    returnReasonError,
    returning,
    returnReasonPresets,
    handleOpenReturnModal,
    handleCloseReturnModal,
    handleChangeReturnReason,
    handleSelectReturnPreset,
    handleSubmitReturnOrder,
    orderStatusBadge,
    paymentStatusBadge,
    paymentMethodLabel,
    handleCompleteOrder,
    handleCancelOrder,
    handleReorder,
    handleCloseReorderModal,
  } = useOrderDetail(orderIdentifier);

  return (
    <View style={[styles.container, { paddingTop: insets.top, backgroundColor: colors.background }]}>
      <Header
        title={`Đơn Hàng #${order?.orderCode || orderIdentifier}`}
        showBack
        onBack={() => navigation.goBack()}
      />

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.loadingText, { color: colors.textMuted }]}>Đang tải chi tiết đơn hàng...</Text>
        </View>
      ) : !order ? (
        <View style={styles.centerBox}>
          <Text style={styles.errorText}>Không tìm thấy thông tin đơn hàng</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          scrollEnabled={!isMapInteracting}
        >
          {/* Status highlight */}
          <View style={[styles.statusCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.statusRow}>
              <View style={[styles.statusIconBox, { backgroundColor: colors.primaryMuted }]}>
                <Ionicons name="cube" size={24} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.statusCode, { color: colors.text }]}>#{order.orderCode}</Text>
                {order.createdAt ? (
                  <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 2 }}>
                    Ngày đặt: {formatDateTimeVi(order.createdAt)}
                  </Text>
                ) : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
                  <View style={{ backgroundColor: orderStatusBadge.bg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 }}>
                    <Text style={{ color: orderStatusBadge.text, fontSize: 12, fontWeight: '700' }}>
                      {orderStatusBadge.label}
                    </Text>
                  </View>
                </View>
              </View>
            </View>
            {order.packVerified && (
              <View style={styles.verifiedTag}>
                <Ionicons name="checkmark-circle" size={16} color="#15803d" />
                <Text style={styles.verifiedText}>Kiện hàng đã kiểm đếm Barcode niêm phong an toàn</Text>
              </View>
            )}
          </View>

          {/* Bản đồ giao hàng trực quan với xe đang chạy */}
          {(() => {
            const addrObj =
              order.shippingAddress && typeof order.shippingAddress === 'object'
                ? order.shippingAddress
                : null;
            const formattedAddr = addrObj
              ? [addrObj.address, addrObj.city].filter(Boolean).join(', ')
              : (typeof order.shippingAddress === 'string' && order.shippingAddress) ||
                'Địa chỉ tiêu chuẩn';
            const showTrackingMap = [
              'confirmed',
              'processing',
              'shipped',
              'shipping',
              'delivered',
              'completed',
            ].includes((order.status || '').toLowerCase());
            return (
              <>
                {showTrackingMap && (
                  <DeliveryTrackingMap
                    orderStatus={order.status}
                    trackingCode={order.trackingCode}
                    destLat={addrObj?.latitude}
                    destLng={addrObj?.longitude}
                    destAddress={formattedAddr}
                    height={280}
                    onInteractionStart={() => setIsMapInteracting(true)}
                    onInteractionEnd={() => setIsMapInteracting(false)}
                  />
                )}

                {/* Delivery Info */}
                <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>ĐỊA CHỈ NHẬN HÀNG</Text>

                  <Text style={[styles.customerName, { color: colors.text }]}>
                    {addrObj?.fullName || order.customerName || 'Khách hàng AP Sports'}
                  </Text>
                  {(addrObj?.phone || order.customerPhone) && (
                    <Text style={[styles.customerPhone, { color: colors.textMuted }]}>
                      {addrObj?.phone || order.customerPhone}
                    </Text>
                  )}
                  <Text style={[styles.addressText, { color: colors.textSecondary }]}>
                    {formattedAddr}
                  </Text>
                  {order.trackingCode && (
                    <View style={[styles.trackingBox, { backgroundColor: colors.surface2, borderColor: colors.border }]}>
                      <Text style={[styles.trackingLabel, { color: colors.textMuted }]}>Mã vận đơn GHN:</Text>
                      <Text style={[styles.trackingCode, { color: colors.primary }]}>{order.trackingCode}</Text>
                    </View>
                  )}
                </View>
              </>
            );
          })()}

          {/* Product Items */}
          <OrderDetailItems
            items={order.items || []}
            canReview={canReview}
            onReviewItem={(item) =>
              navigation.navigate('CreateReview', {
                productId: item.productId,
                orderItemId: item.id,
                productName: item.productName,
                productImage: item.image,
                variantSummary: item.attributes || item.sku,
              })
            }
          />

          {/* Payment Summary */}
          <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>CHI TIẾT THANH TOÁN</Text>
            <View style={styles.feeRow}>
              <Text style={[styles.feeLabel, { color: colors.textMuted }]}>Phương thức thanh toán:</Text>
              <Text style={[styles.feeVal, { color: colors.text }]}>{paymentMethodLabel}</Text>
            </View>
            <View style={styles.feeRow}>
              <Text style={[styles.feeLabel, { color: colors.textMuted }]}>Trạng thái thanh toán:</Text>
              <View style={{ backgroundColor: paymentStatusBadge.bg, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 }}>
                <Text style={{ color: paymentStatusBadge.text, fontSize: 12, fontWeight: '700' }}>
                  {paymentStatusBadge.label}
                </Text>
              </View>
            </View>
            <View style={styles.feeRow}>
              <Text style={[styles.feeLabel, { color: colors.textMuted }]}>Tiền hàng:</Text>
              <Text style={[styles.feeVal, { color: colors.text }]}>{formatCurrency(order.totalAmount)}</Text>
            </View>
            <View style={styles.feeRow}>
              <Text style={[styles.feeLabel, { color: colors.textMuted }]}>Phí giao hàng:</Text>
              <Text style={[styles.feeVal, { color: colors.text }]}>{formatCurrency(order.shippingFee)}</Text>
            </View>
            {order.discountAmount ? (
              <View style={styles.feeRow}>
                <Text style={[styles.feeLabel, { color: colors.textMuted }]}>Giảm giá Voucher:</Text>
                <Text style={[styles.feeVal, { color: colors.error }]}>
                  -{formatCurrency(order.discountAmount)}
                </Text>
              </View>
            ) : null}
            <View style={[styles.feeRow, styles.totalRow, { borderTopColor: colors.border }]}>
              <Text style={[styles.totalLabel, { color: colors.text }]}>Tổng thanh toán:</Text>
              <Text style={[styles.totalVal, { color: colors.primary }]}>{formatCurrency(order.finalAmount)}</Text>
            </View>
          </View>

          {/* Nút hành động đơn hàng */}
          {canComplete && (
            <TouchableOpacity
              style={styles.btnComplete}
              onPress={handleCompleteOrder}
              disabled={actionLoading}
            >
              {actionLoading ? (
                <ActivityIndicator size="small" color={Colors.white} />
              ) : (
                <>
                  <Ionicons name="checkmark-done" size={20} color={Colors.white} />
                  <Text style={styles.btnCompleteText}>Đã Nhận Được Hàng & Hoàn Tất</Text>
                </>
              )}
            </TouchableOpacity>
          )}

          {canCancel && (
            <TouchableOpacity
              style={styles.btnCancel}
              onPress={handleCancelOrder}
              disabled={actionLoading}
            >
              <Text style={styles.btnCancelText}>Hủy Đơn Hàng Này</Text>
            </TouchableOpacity>
          )}

          {returnEligibility.note ? (
            <View
              style={[
                styles.returnNoticeBanner,
                {
                  backgroundColor: canReturn ? '#fef3c7' : colors.surface2,
                  borderColor: canReturn ? '#fde68a' : colors.border,
                },
              ]}
            >
              <Ionicons
                name="time-outline"
                size={16}
                color={canReturn ? '#b45309' : colors.textMuted}
              />
              <Text
                style={[
                  styles.returnNoticeText,
                  { color: canReturn ? '#92400e' : colors.textMuted },
                ]}
              >
                {returnEligibility.note}
              </Text>
            </View>
          ) : null}

          {canReturn && (
            <TouchableOpacity
              style={styles.btnReturn}
              onPress={handleOpenReturnModal}
              disabled={returning}
              activeOpacity={0.85}
            >
              {returning ? (
                <ActivityIndicator size="small" color={Colors.white} />
              ) : (
                <>
                  <Ionicons name="return-down-back" size={18} color={Colors.white} />
                  <Text style={styles.btnCompleteText}>Yêu Cầu Trả Hàng / Hoàn Tiền</Text>
                </>
              )}
            </TouchableOpacity>
          )}

          {canReorder && (
            <TouchableOpacity
              style={styles.btnReorder}
              onPress={handleReorder}
              disabled={reordering}
              activeOpacity={0.85}
            >
              {reordering ? (
                <ActivityIndicator size="small" color={Colors.white} />
              ) : (
                <>
                  <Ionicons name="cart-outline" size={20} color={Colors.white} />
                  <Text style={styles.btnCompleteText}>Mua Lại Đơn Hàng Này</Text>
                </>
              )}
            </TouchableOpacity>
          )}

          {order.status === 'completed' && !order.deliveryReview && (
            <TouchableOpacity
              style={[styles.btnComplete, { backgroundColor: colors.primary }]}
              onPress={() => setIsDeliveryReviewModalOpen(true)}
            >
              <Ionicons name="star" size={18} color="#ffffff" />
              <Text style={styles.btnCompleteText}>Đánh Giá Giao Hàng & Shipper</Text>
            </TouchableOpacity>
          )}

          {order.deliveryReview && (
            <View
              style={[
                styles.sectionCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <Text style={[styles.sectionTitle, { color: colors.textMuted, marginBottom: 0 }]}>
                  ĐÁNH GIÁ GIAO HÀNG CỦA BẠN
                </Text>
                <View style={{ flexDirection: 'row', gap: 2 }}>
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Ionicons
                      key={s}
                      name={s <= (order.deliveryReview?.rating || 0) ? 'star' : 'star-outline'}
                      size={14}
                      color={s <= (order.deliveryReview?.rating || 0) ? '#f59e0b' : colors.textFaint}
                    />
                  ))}
                </View>
              </View>
              {order.deliveryReview.tags && order.deliveryReview.tags.length > 0 && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
                  {order.deliveryReview.tags.map((t) => (
                    <View
                      key={t}
                      style={{
                        backgroundColor: colors.primaryMuted,
                        paddingHorizontal: 8,
                        paddingVertical: 3,
                        borderRadius: 999,
                      }}
                    >
                      <Text style={{ fontSize: 10, fontWeight: '700', color: colors.primary }}>{t}</Text>
                    </View>
                  ))}
                </View>
              )}
              {order.deliveryReview.comment ? (
                <Text style={{ fontSize: 12, color: colors.textSecondary, lineHeight: 18 }}>
                  “{order.deliveryReview.comment}”
                </Text>
              ) : null}
              {order.deliveryReview.adminReply ? (
                <View
                  style={{
                    marginTop: 8,
                    padding: 10,
                    borderRadius: 10,
                    backgroundColor: colors.surface2,
                    borderWidth: 1,
                    borderColor: colors.border,
                  }}
                >
                  <Text style={{ fontSize: 11, fontWeight: '700', color: colors.primary, marginBottom: 2 }}>
                    Phản hồi CSKH ({order.deliveryReview.repliedByName || 'AP Sports'}):
                  </Text>
                  <Text style={{ fontSize: 12, color: colors.textSecondary }}>
                    {order.deliveryReview.adminReply}
                  </Text>
                </View>
              ) : null}
            </View>
          )}
        </ScrollView>
      )}

      {order && (
        <DeliveryReviewModal
          visible={isDeliveryReviewModalOpen}
          orderCode={order.orderCode}
          shipperName={order.shipperName}
          shippingProvider={order.shippingProvider}
          onClose={() => setIsDeliveryReviewModalOpen(false)}
          onSuccess={handleDeliveryReviewSubmitted}
        />
      )}

      <ReorderResultModal
        visible={reorderModalState.visible}
        orderCode={reorderModalState.orderCode}
        summaryMessage={reorderModalState.summaryMessage}
        addedItems={reorderModalState.addedItems}
        adjustedItems={reorderModalState.adjustedItems}
        skippedItems={reorderModalState.skippedItems}
        hasUsableCartItem={reorderModalState.hasUsableCartItem}
        statusVariant={reorderModalState.statusVariant}
        errorMessage={reorderModalState.errorMessage}
        onClose={handleCloseReorderModal}
        onGoToCart={() => {
          handleCloseReorderModal();
          navigation.navigate('MainTabs', { screen: 'CartTab' });
        }}
      />

      <ReturnOrderModal
        visible={returnModalVisible}
        orderCode={order?.orderCode || ''}
        reason={returnReason}
        reasonError={returnReasonError}
        reasonPresets={returnReasonPresets}
        eligibilityNote={returnEligibility.note}
        submitting={returning}
        onChangeReason={handleChangeReturnReason}
        onSelectPreset={handleSelectReturnPreset}
        onSubmit={handleSubmitReturnOrder}
        onClose={handleCloseReturnModal}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    padding: Spacing.md,
    gap: Spacing.md,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: Spacing.sm,
    color: Colors.slate500,
  },
  errorText: {
    color: Colors.error,
    fontWeight: Typography.weights.bold,
  },
  statusCard: {
    backgroundColor: Colors.white,
    padding: Spacing.md,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    borderColor: Colors.slate200,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  statusIconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusCode: {
    fontSize: Typography.sizes.md,
    fontWeight: Typography.weights.black,
    color: Colors.slate900,
  },
  statusLabel: {
    fontSize: Typography.sizes.xs,
    color: Colors.primary,
    fontWeight: Typography.weights.bold,
    marginTop: 2,
  },
  verifiedTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#f0fdf4',
    padding: Spacing.xs + 2,
    borderRadius: BorderRadius.sm,
    marginTop: Spacing.sm,
  },
  verifiedText: {
    fontSize: 11,
    fontWeight: Typography.weights.bold,
    color: '#15803d',
  },
  sectionCard: {
    backgroundColor: Colors.white,
    padding: Spacing.md,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    borderColor: Colors.slate200,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: Typography.weights.black,
    color: Colors.slate400,
    letterSpacing: 0.5,
    marginBottom: Spacing.sm,
  },
  customerName: {
    fontSize: Typography.sizes.sm,
    fontWeight: Typography.weights.bold,
    color: Colors.slate900,
  },
  customerPhone: {
    fontSize: Typography.sizes.xs,
    color: Colors.slate500,
    marginTop: 2,
  },
  addressText: {
    fontSize: Typography.sizes.xs,
    color: Colors.slate700,
    marginTop: 4,
    lineHeight: 18,
  },
  trackingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: '#e0f2fe',
    padding: Spacing.sm,
    borderRadius: BorderRadius.md,
    marginTop: Spacing.sm,
  },
  trackingLabel: {
    fontSize: Typography.sizes.xs,
    color: Colors.secondary,
    fontWeight: Typography.weights.bold,
  },
  trackingCode: {
    fontSize: Typography.sizes.xs,
    fontWeight: Typography.weights.black,
    color: Colors.secondary,
  },
  feeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  feeLabel: {
    fontSize: Typography.sizes.xs,
    color: Colors.slate500,
  },
  feeVal: {
    fontSize: Typography.sizes.xs,
    fontWeight: Typography.weights.bold,
    color: Colors.slate800,
  },
  totalRow: {
    borderTopWidth: 1,
    borderTopColor: Colors.slate200,
    paddingTop: Spacing.sm,
    marginTop: Spacing.xs,
  },
  totalLabel: {
    fontSize: Typography.sizes.sm,
    fontWeight: Typography.weights.black,
    color: Colors.slate900,
  },
  totalVal: {
    fontSize: Typography.sizes.md,
    fontWeight: Typography.weights.black,
    color: Colors.primaryDark,
  },
  btnComplete: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#16a34a',
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  btnReorder: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0284c7',
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  btnReturn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#d97706',
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  returnNoticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: Spacing.sm + 4,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginTop: Spacing.xs,
  },
  returnNoticeText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
  },
  btnCompleteText: {
    color: Colors.white,
    fontSize: Typography.sizes.sm,
    fontWeight: Typography.weights.bold,
  },
  btnCancel: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.slate300,
    marginTop: Spacing.xs,
    marginBottom: Spacing.xl,
  },
  btnCancelText: {
    color: Colors.slate600,
    fontSize: Typography.sizes.xs,
    fontWeight: Typography.weights.bold,
  },
});
