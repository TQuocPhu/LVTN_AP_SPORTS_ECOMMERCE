import { Order } from '../types';

export const MOBILE_RETURN_REASON_PRESETS: string[] = [
  'Sản phẩm không vừa size / kích cỡ',
  'Sản phẩm bị lỗi kỹ thuật hoặc hư hỏng',
  'Shop giao sai mẫu mã / sai màu sắc',
  'Sản phẩm không giống mô tả',
];

export const MIN_MOBILE_RETURN_REASON_LENGTH = 5;
const RETURN_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export interface MobileReturnEligibility {
  canReturn: boolean;
  isExpired: boolean;
  note: string | null;
}

/**
 * Đánh giá điều kiện và thông báo thời hạn Trả Hàng 7 ngày cho một đơn hàng trên Mobile App.
 * Ưu tiên sử dụng metadata server (returnEligible, returnEligibilityNote) để đồng bộ tuyệt đối với Backend.
 */
export function resolveMobileReturnEligibility(order?: Order | null): MobileReturnEligibility {
  if (!order) {
    return { canReturn: false, isExpired: false, note: null };
  }

  const st = String(order.status || '').toLowerCase();
  if (st !== 'delivered' && st !== 'completed') {
    return { canReturn: false, isExpired: false, note: null };
  }

  if (typeof order.returnEligible === 'boolean') {
    return {
      canReturn: order.returnEligible,
      isExpired: !order.returnEligible,
      note: order.returnEligibilityNote || null,
    };
  }

  const deliveredIso = order.deliveredAt || order.updatedAt;
  if (!deliveredIso) {
    return {
      canReturn: st === 'delivered',
      isExpired: false,
      note: order.returnEligibilityNote || null,
    };
  }

  const deliveredMs = new Date(deliveredIso).getTime();
  if (Number.isNaN(deliveredMs)) {
    return { canReturn: st === 'delivered', isExpired: false, note: null };
  }

  const withinWindow = Date.now() <= deliveredMs + RETURN_WINDOW_MS;
  return {
    canReturn: withinWindow,
    isExpired: !withinWindow,
    note: withinWindow
      ? 'Hỗ trợ trả hàng trong 7 ngày kể từ khi giao hàng'
      : 'Đã quá thời hạn trả hàng 7 ngày kể từ ngày giao hàng',
  };
}
