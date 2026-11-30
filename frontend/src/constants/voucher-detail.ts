/**
 * Hằng số ánh xạ nhãn tiếng Việt cho Chi Tiết Mã Giảm Giá (Admin).
 * Đảm bảo hiển thị thân thiện với quản trị viên / CEO, đồng bộ dữ liệu lấy từ cơ sở dữ liệu.
 */

/**
 * Ánh xạ loại ưu đãi sang tên tiếng Việt nghiệp vụ.
 */
export const VOUCHER_TYPE_LABELS: Record<string, string> = {
  FIXED: 'Giảm tiền cố định',
  PERCENT: 'Giảm theo phần trăm (%)',
  FREESHIP: 'Hỗ trợ phí vận chuyển',
};

/**
 * Ánh xạ phạm vi áp dụng lưu trong DB sang nhãn tiếng Việt rõ ràng.
 * Hiện tại hệ thống vận hành 2 phạm vi chính: ALL (Toàn bộ đơn hàng) và FREESHIP (Phí vận chuyển).
 * Các giá trị mở rộng khác (nếu có từ DB) sẽ được quy đổi an toàn sang tiếng Việt.
 */
export const VOUCHER_CATEGORY_SCOPE_LABELS: Record<string, string> = {
  ALL: 'Áp dụng cho toàn bộ đơn hàng',
  FREESHIP: 'Áp dụng cho phí vận chuyển',
  FASHION: 'Quần áo thể thao',
  APPAREL: 'Dụng cụ thể thao',
  SHOES: 'Giày thể thao',
};

/**
 * Hàm chuyển đổi giá trị categoryScope từ DB sang nhãn tiếng Việt dễ đọc.
 */
export function resolveVoucherScopeLabel(scope?: string | null, type?: string | null): string {
  if (type === 'FREESHIP' || scope === 'FREESHIP') {
    return VOUCHER_CATEGORY_SCOPE_LABELS.FREESHIP;
  }
  if (!scope || !scope.trim()) {
    return VOUCHER_CATEGORY_SCOPE_LABELS.ALL;
  }
  const normalized = scope.trim().toUpperCase();
  return VOUCHER_CATEGORY_SCOPE_LABELS[normalized] || `Phạm vi riêng (${scope.trim()})`;
}

/**
 * Hàm chuyển đổi trạng thái vận hành lưu trong DB sang nhãn tiếng Việt cho CEO.
 */
export function resolveVoucherOperationalLabel(
  status?: string | null,
  displayStatus?: string | null,
  isActive?: boolean | null
): string {
  if (displayStatus && displayStatus.trim()) {
    return displayStatus.trim();
  }
  if (isActive === false || status === 'disabled') {
    return 'Đang tạm dừng';
  }
  switch ((status || '').toLowerCase()) {
    case 'active':
      return 'Đang diễn ra';
    case 'scheduled':
      return 'Sắp diễn ra';
    case 'expired':
      return 'Đã hết hạn / Hết lượt';
    default:
      return 'Đang hoạt động';
  }
}
