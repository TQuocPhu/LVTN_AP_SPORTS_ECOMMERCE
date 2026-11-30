'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  resolveVoucherOperationalLabel,
  resolveVoucherScopeLabel,
  VOUCHER_TYPE_LABELS,
} from '@/constants/voucher-detail';
import { Voucher } from '@/types/voucher';

/**
 * Custom Hook quản lý logic hiển thị và tương tác trong Modal Chi Tiết Mã Giảm Giá.
 * Tách toàn bộ state & xử lý định dạng ra khỏi Component theo chuẩn Layer Architecture.
 */
export function useVoucherDetailModal(voucher: Voucher | null, isOpen: boolean) {
  // Trạng thái hiển thị phản hồi khi người dùng bấm sao chép mã ưu đãi
  const [copiedCode, setCopiedCode] = useState(false);

  // Reset trạng thái sao chép khi đóng modal hoặc chuyển sang mã khác
  useEffect(() => {
    setCopiedCode(false);
  }, [isOpen, voucher?.id]);

  // Xử lý sao chép mã voucher vào clipboard
  const handleCopyCode = useCallback(async () => {
    if (!voucher?.code) return;
    try {
      await navigator.clipboard.writeText(voucher.code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      setCopiedCode(false);
    }
  }, [voucher?.code]);

  // Định dạng tiền tệ VNĐ
  const formatCurrency = useCallback((val?: number | null) => {
    if (val === undefined || val === null) return '0 ₫';
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val);
  }, []);

  // Định dạng ngày giờ chuẩn Việt Nam
  const formatDateVi = useCallback((dateStr?: string | null, emptyLabel = 'Không giới hạn (Vĩnh viễn)') => {
    if (!dateStr) return emptyLabel;
    return new Date(dateStr).toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }, []);

  // Chuẩn hóa bộ thông số cấu hình lấy từ DB để hiển thị rõ ràng cho CEO/Quản trị
  const programSpec = useMemo(() => {
    if (!voucher) return null;

    const isActivated = voucher.isActive ?? voucher.active ?? voucher.status !== 'disabled';
    const isExpired = voucher.status === 'expired';
    const typeLabel = VOUCHER_TYPE_LABELS[voucher.type] || voucher.type;
    const scopeLabel = resolveVoucherScopeLabel(voucher.categoryScope, voucher.type);
    const operationalLabel = resolveVoucherOperationalLabel(
      voucher.status,
      voucher.displayStatus,
      isActivated
    );

    // Giá trị ưu đãi gốc
    const formattedValue =
      voucher.type === 'PERCENT'
        ? `${voucher.value}%`
        : formatCurrency(voucher.value);

    // Mức giảm tối đa (đối với % hoặc Freeship)
    const formattedMaxDiscount =
      voucher.type === 'FIXED'
        ? 'Không áp dụng (giảm cố định)'
        : voucher.maxDiscountAmount && voucher.maxDiscountAmount > 0
        ? formatCurrency(voucher.maxDiscountAmount)
        : voucher.type === 'FREESHIP'
        ? formatCurrency(voucher.value)
        : 'Không giới hạn trần giảm';

    // Tổng lượt phát hành
    const formattedUsageLimit =
      voucher.usageLimit && voucher.usageLimit > 0
        ? `${voucher.usageLimit.toLocaleString('vi-VN')} lượt`
        : 'Không giới hạn';

    return {
      idLabel: `#${voucher.id}`,
      code: voucher.code,
      typeLabel,
      formattedValue,
      formattedMaxDiscount,
      formattedMinOrder: formatCurrency(voucher.minOrderValue || 0),
      scopeLabel,
      formattedUsageLimit,
      usedCountLabel: `${(voucher.usedCount ?? 0).toLocaleString('vi-VN')} lượt`,
      userLimitLabel: `${voucher.userUsageLimit || 1} lượt / khách hàng`,
      isActivated,
      isExpired,
      statusKey: voucher.status,
      activationLabel: isActivated ? 'Đang bật (Cho phép sử dụng)' : 'Đang tắt (Khóa phát hành)',
      operationalLabel,
      startsAtLabel: formatDateVi(voucher.startsAt, 'Có hiệu lực ngay khi tạo'),
      expiresAtLabel: formatDateVi(voucher.expiresAt, 'Không giới hạn thời gian'),
      createdAtLabel: formatDateVi(voucher.createdAt, 'Chưa ghi nhận'),
      updatedAtLabel: formatDateVi(voucher.updatedAt, 'Chưa cập nhật'),
    };
  }, [voucher, formatCurrency, formatDateVi]);

  return {
    copiedCode,
    handleCopyCode,
    formatCurrency,
    formatDateVi,
    programSpec,
  };
}
