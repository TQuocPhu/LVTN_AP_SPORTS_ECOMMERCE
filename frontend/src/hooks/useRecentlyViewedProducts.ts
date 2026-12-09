'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { Product } from '@/types/product';
import {
  RECENTLY_VIEWED_EVENT,
  RECENTLY_VIEWED_STORAGE_KEY,
  getRecentlyViewedProducts,
  clearRecentlyViewedProducts,
} from '@/utils/recently-viewed';

interface UseRecentlyViewedProductsOptions {
  /** ID sản phẩm cần loại trừ khỏi danh sách hiển thị (dùng ở Trang Chi Tiết Sản Phẩm) */
  excludeProductId?: number;
  /** Số lượng tối đa sản phẩm cần hiển thị */
  limit?: number;
}

export interface UseRecentlyViewedProductsReturn {
  products: Product[];
  isReady: boolean;
  clearHistory: () => void;
}

/**
 * Custom Hook quản lý danh sách "Sản Phẩm Bạn Vừa Xem" cho Khách hàng.
 * Tuân thủ nghiêm ngặt kiến trúc Layer Architecture:
 * - Tách toàn bộ state/localStorage/event-listener ra khỏi Component UI.
 * - Hỗ trợ đồng bộ real-time giữa các tab (storage event) và trong cùng tab (custom event).
 */
export function useRecentlyViewedProducts(
  options: UseRecentlyViewedProductsOptions = {},
): UseRecentlyViewedProductsReturn {
  const { excludeProductId, limit = 8 } = options;

  const [rawProducts, setRawProducts] = useState<Product[]>([]);
  const [isReady, setIsReady] = useState<boolean>(false);

  // Tải lại danh sách mới nhất từ localStorage
  const syncFromStorage = useCallback(() => {
    setRawProducts(getRecentlyViewedProducts());
    setIsReady(true);
  }, []);

  useEffect(() => {
    syncFromStorage();

    // Lắng nghe cập nhật trong cùng tab và giữa các tab khác nhau của trình duyệt
    const handleLocalUpdate = () => syncFromStorage();
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === RECENTLY_VIEWED_STORAGE_KEY || event.key === null) {
        syncFromStorage();
      }
    };

    window.addEventListener(RECENTLY_VIEWED_EVENT, handleLocalUpdate);
    window.addEventListener('storage', handleStorageChange);

    return () => {
      window.removeEventListener(RECENTLY_VIEWED_EVENT, handleLocalUpdate);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [syncFromStorage]);

  // Lọc bỏ sản phẩm đang xem (nếu có) và giới hạn số phần tử hiển thị
  const products = useMemo(() => {
    const filtered = excludeProductId
      ? rawProducts.filter((item) => item.id !== excludeProductId)
      : rawProducts;
    return filtered.slice(0, limit);
  }, [rawProducts, excludeProductId, limit]);

  // Xóa toàn bộ lịch sử đã xem
  const clearHistory = useCallback(() => {
    clearRecentlyViewedProducts();
    setRawProducts([]);
  }, []);

  return {
    products,
    isReady,
    clearHistory,
  };
}
