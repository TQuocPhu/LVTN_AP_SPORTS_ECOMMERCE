'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { usePathname } from 'next/navigation';
import { toast } from 'sonner';
import { productController } from '@/controllers/product-controller';
import { Product, ProductDetail } from '@/types/product';
import {
  COMPARE_EVENT,
  COMPARE_STORAGE_KEY,
  MAX_COMPARE_ITEMS,
  CompareProductItem,
  getCompareProducts,
  toggleCompareProduct,
  removeCompareProduct,
  clearCompareProducts,
  mergeCompareProductDetails,
} from '@/utils/product-compare';

export interface CompareDisplayItem extends CompareProductItem {
  categoryLabel: string;
  formattedPrice: string;
  formattedOriginalPrice: string | null;
  ratingLabel: string;
  inStock: boolean;
  stockLabel: string;
  weightLabel: string;
  colorsLabel: string;
  sizesLabel: string;
}

export interface CompareSpecRow {
  key: string;
  hasDifference: boolean;
  values: Array<{ productId: number; value: string }>;
}

/**
 * Trích xuất danh sách màu sắc hoặc kích thước duy nhất của biến thể sản phẩm để hiển thị so sánh.
 */
function extractDistinctAttributeList(
  item: CompareProductItem,
  field: 'color' | 'size'
): string {
  if (!item.variants || item.variants.length === 0) return 'Mặc định';
  const values = Array.from(
    new Set(
      item.variants
        .map((v) => v[field])
        .filter((val): val is string => Boolean(val && val.trim()))
    )
  );
  return values.length > 0 ? values.join(', ') : 'Mặc định';
}

/**
 * Custom Hook quản lý toàn bộ luồng So Sánh Sản Phẩm (tối đa 3 món) trên Web Khách hàng.
 * Tự động nạp chi tiết `specifications` & `variants` từ API khi mở bảng so sánh
 * và chuẩn hóa sẵn toàn bộ dữ liệu hiển thị cho UI.
 */
export function useProductCompare() {
  const pathname = usePathname();
  const [compareItems, setCompareItems] = useState<CompareProductItem[]>([]);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [loadingDetails, setLoadingDetails] = useState<boolean>(false);

  const isHiddenRoute = useMemo(() => {
    return Boolean(pathname?.startsWith('/admin') || pathname?.startsWith('/demo'));
  }, [pathname]);

  const syncFromStorage = useCallback(() => {
    setCompareItems(getCompareProducts());
  }, []);

  useEffect(() => {
    syncFromStorage();

    const handleLocalUpdate = () => syncFromStorage();
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === COMPARE_STORAGE_KEY || event.key === null) {
        syncFromStorage();
      }
    };

    window.addEventListener(COMPARE_EVENT, handleLocalUpdate);
    window.addEventListener('storage', handleStorageChange);

    return () => {
      window.removeEventListener(COMPARE_EVENT, handleLocalUpdate);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [syncFromStorage]);

  const isInCompare = useCallback(
    (productId?: number | null) => {
      if (!productId) return false;
      return compareItems.some((item) => item.id === productId);
    },
    [compareItems]
  );

  const handleToggleCompare = useCallback(
    (product: Product | ProductDetail | CompareProductItem) => {
      const result = toggleCompareProduct(product);
      setCompareItems(result.items);

      if (result.status === 'limit_reached') {
        toast.warning(
          `Chỉ có thể so sánh tối đa ${MAX_COMPARE_ITEMS} sản phẩm cùng lúc. Vui lòng gỡ bớt 1 sản phẩm trước khi thêm mới.`,
          { id: 'compare-limit-warning' }
        );
      } else if (result.status === 'added') {
        toast.success(`Đã thêm "${product.name}" vào khay so sánh.`, {
          id: `compare-toggle-${product.id}`,
        });
      } else {
        toast.info(`Đã gỡ "${product.name}" khỏi khay so sánh.`, {
          id: `compare-toggle-${product.id}`,
        });
      }
    },
    []
  );

  const handleRemoveItem = useCallback((productId: number) => {
    const next = removeCompareProduct(productId);
    setCompareItems(next);
    if (next.length === 0) {
      setIsModalOpen(false);
    }
  }, []);

  const handleClearAll = useCallback(() => {
    setCompareItems(clearCompareProducts());
    setIsModalOpen(false);
  }, []);

  // Khi mở bảng so sánh, nạp bổ sung chi tiết specifications & variants cho các sản phẩm chỉ mới có bản tóm tắt
  const openCompareModal = useCallback(async () => {
    const current = getCompareProducts();
    setCompareItems(current);
    setIsModalOpen(true);

    const missingDetails = current.filter((item) => !item.detailsLoaded);
    if (missingDetails.length === 0) return;

    setLoadingDetails(true);
    try {
      const settled = await Promise.allSettled(
        missingDetails.map((item) => productController.getProductBySlug(item.slug))
      );
      const loadedDetails: ProductDetail[] = [];
      settled.forEach((res) => {
        if (res.status === 'fulfilled' && res.value?.data) {
          loadedDetails.push(res.value.data);
        }
      });
      if (loadedDetails.length > 0) {
        setCompareItems(mergeCompareProductDetails(loadedDetails));
      }
    } catch {
      // Giữ nguyên dữ liệu hiện có nếu lỗi mạng
    } finally {
      setLoadingDetails(false);
    }
  }, []);

  const closeCompareModal = useCallback(() => {
    setIsModalOpen(false);
  }, []);

  // Hợp nhất toàn bộ tên thông số kỹ thuật (specifications) từ các sản phẩm đang so sánh
  const specificationKeys = useMemo(() => {
    const keySet = new Set<string>();
    compareItems.forEach((item) => {
      if (item.specifications) {
        Object.keys(item.specifications).forEach((k) => {
          if (k.trim()) keySet.add(k);
        });
      }
    });
    return Array.from(keySet);
  }, [compareItems]);

  // Định dạng giá VNĐ an toàn
  const formatCurrency = useCallback((val?: number) => {
    if (val === undefined || val === null) return '---';
    return new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency: 'VND',
    }).format(val);
  }, []);

  // Chuẩn hóa toàn bộ dữ liệu hiển thị cho Modal So Sánh để Component chỉ render thuần
  const compareDisplayItems = useMemo<CompareDisplayItem[]>(() => {
    return compareItems.map((item) => {
      const inStock = item.status !== 'discontinued' && item.totalStock > 0;
      const hasDiscount = Boolean(item.originalPrice && item.originalPrice > item.price);
      const ratingLabel =
        item.reviewsCount && item.reviewsCount > 0
          ? `${(item.rating ?? 0).toFixed(1)} (${item.reviewsCount} lượt)`
          : 'Chưa có đánh giá';

      return {
        ...item,
        categoryLabel: item.primaryCategoryName || 'AP Sports',
        formattedPrice: formatCurrency(item.price),
        formattedOriginalPrice: hasDiscount ? formatCurrency(item.originalPrice) : null,
        ratingLabel,
        inStock,
        stockLabel: inStock ? `Còn ${item.totalStock} ${item.unit}` : 'Hết hàng / Ngừng bán',
        weightLabel: item.weight ? `${item.weight} gram` : 'Tiêu chuẩn (500g)',
        colorsLabel: extractDistinctAttributeList(item, 'color'),
        sizesLabel: extractDistinctAttributeList(item, 'size'),
      };
    });
  }, [compareItems, formatCurrency]);

  // Chuẩn hóa sẵn từng dòng thông số kỹ thuật và cờ khác biệt để UI không tự tính toán
  const specRows = useMemo<CompareSpecRow[]>(() => {
    return specificationKeys.map((specKey) => {
      const values = compareItems.map((item) => ({
        productId: item.id,
        value: item.specifications?.[specKey] || '---',
      }));
      const hasDifference = new Set(values.map((v) => v.value)).size > 1;
      return {
        key: specKey,
        hasDifference,
        values,
      };
    });
  }, [compareItems, specificationKeys]);

  return {
    compareItems,
    compareDisplayItems,
    specRows,
    isHiddenRoute,
    isModalOpen,
    loadingDetails,
    specificationKeys,
    maxCompareItems: MAX_COMPARE_ITEMS,
    isInCompare,
    handleToggleCompare,
    handleRemoveItem,
    handleClearAll,
    openCompareModal,
    closeCompareModal,
    formatCurrency,
  };
}
