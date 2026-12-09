import { useState, useEffect, useCallback, useMemo } from 'react';
import { DeviceEventEmitter } from 'react-native';
import { appAlert } from '../context/AlertContext';
import { productController } from '../controllers/product-controller';
import { Product } from '../types';
import { formatCurrency } from '../utils/formatCurrency';
import {
  COMPARE_EVENT,
  MAX_COMPARE_ITEMS,
  MobileCompareItem,
  getMobileCompareProducts,
  toggleMobileCompareProduct,
  removeMobileCompareProduct,
  clearMobileCompareProducts,
  mergeMobileCompareDetails,
} from '../utils/productCompare';

export interface MobileCompareDisplayItem extends MobileCompareItem {
  formattedPrice: string;
  formattedOriginalPrice: string | null;
  ratingLabel: string;
  brandCategoryLabel: string;
  stockLabel: string;
  inStock: boolean;
  hasVariants: boolean;
  weightLabel: string;
  colorsLabel: string;
  sizesLabel: string;
}

export interface MobileCompareSpecRow {
  key: string;
  hasDifference: boolean;
  values: Array<{ productId: number; value: string }>;
}

/**
 * Trích xuất danh sách màu sắc hoặc kích thước duy nhất từ biến thể sản phẩm trên Mobile.
 */
function extractDistinctMobileVariantValues(
  item: MobileCompareItem,
  field: 'color' | 'size'
): string {
  if (!item.variants || item.variants.length === 0) return 'Mặc định';
  const vals = Array.from(
    new Set(
      item.variants
        .map((v) => v[field])
        .filter((val): val is string => Boolean(val && val.trim()))
    )
  );
  return vals.length > 0 ? vals.join(', ') : 'Mặc định';
}

function resolveTotalStock(item: MobileCompareItem): number {
  if (!item.variants || item.variants.length === 0) return 0;
  return item.variants.reduce((acc, v) => acc + (v.stockQuantity || 0), 0);
}

/**
 * Custom Hook quản lý chức năng So Sánh Sản Phẩm (tối đa 3 món) trên Mobile App.
 * Tự động đồng bộ giữa Danh mục & Chi tiết sản phẩm qua AsyncStorage + DeviceEventEmitter,
 * đồng thời chuẩn hóa sẵn dữ liệu hiển thị để Component UI luôn thuần khiết.
 */
export function useProductCompare() {
  const [compareItems, setCompareItems] = useState<MobileCompareItem[]>([]);
  const [isModalVisible, setIsModalVisible] = useState<boolean>(false);
  const [loadingDetails, setLoadingDetails] = useState<boolean>(false);

  useEffect(() => {
    getMobileCompareProducts().then(setCompareItems);
    const subscription = DeviceEventEmitter.addListener(
      COMPARE_EVENT,
      (updated: MobileCompareItem[]) => {
        if (Array.isArray(updated)) {
          setCompareItems(updated);
        }
      }
    );
    return () => subscription.remove();
  }, []);

  const isInCompare = useCallback(
    (productId?: number | null) => {
      if (!productId) return false;
      return compareItems.some((item) => item.id === productId);
    },
    [compareItems]
  );

  const handleToggleCompare = useCallback(async (product: Product | MobileCompareItem) => {
    const res = await toggleMobileCompareProduct(product);
    setCompareItems(res.items);

    if (res.status === 'limit_reached') {
      appAlert(
        'Đã đạt giới hạn so sánh',
        `Bạn chỉ có thể so sánh tối đa ${MAX_COMPARE_ITEMS} sản phẩm cùng lúc. Hãy gỡ bớt 1 sản phẩm trước nhé.`
      );
    }
  }, []);

  const handleRemoveCompareItem = useCallback(async (productId: number) => {
    const next = await removeMobileCompareProduct(productId);
    setCompareItems(next);
    if (next.length === 0) {
      setIsModalVisible(false);
    }
  }, []);

  const handleClearCompareAll = useCallback(async () => {
    const empty = await clearMobileCompareProducts();
    setCompareItems(empty);
    setIsModalVisible(false);
  }, []);

  const openCompareModal = useCallback(async () => {
    const current = await getMobileCompareProducts();
    setCompareItems(current);
    setIsModalVisible(true);

    const missingDetails = current.filter((item) => !item.detailsLoaded);
    if (missingDetails.length === 0) return;

    setLoadingDetails(true);
    try {
      const settled = await Promise.allSettled(
        missingDetails.map((item) => productController.getProductBySlug(item.slug))
      );
      const loaded: Product[] = [];
      settled.forEach((res) => {
        if (res.status === 'fulfilled' && res.value?.data) {
          loaded.push(res.value.data);
        }
      });
      if (loaded.length > 0) {
        const merged = await mergeMobileCompareDetails(loaded);
        setCompareItems(merged);
      }
    } catch {
      // Giữ nguyên dữ liệu tóm tắt hiện có
    } finally {
      setLoadingDetails(false);
    }
  }, []);

  const closeCompareModal = useCallback(() => {
    setIsModalVisible(false);
  }, []);

  const specificationKeys = useMemo(() => {
    const set = new Set<string>();
    compareItems.forEach((item) => {
      if (item.specifications) {
        Object.keys(item.specifications).forEach((k) => {
          if (k.trim()) set.add(k);
        });
      }
    });
    return Array.from(set);
  }, [compareItems]);

  // Chuỗi tóm tắt tên sản phẩm hiển thị trên thanh nổi so sánh
  const compareNamesPreview = useMemo(() => {
    return compareItems.map((i) => i.name).join(' • ');
  }, [compareItems]);

  // Chuẩn hóa toàn bộ trường hiển thị cho bảng đối chiếu để Modal không chứa logic tính toán
  const compareDisplayItems = useMemo<MobileCompareDisplayItem[]>(() => {
    return compareItems.map((item) => {
      const stock = resolveTotalStock(item);
      const hasVariants = Boolean(item.variants && item.variants.length > 0);
      const inStock = stock > 0;
      const hasDiscount = Boolean(
        item.originalPrice && item.originalPrice > item.basePrice
      );

      return {
        ...item,
        formattedPrice: formatCurrency(item.basePrice),
        formattedOriginalPrice: hasDiscount ? formatCurrency(item.originalPrice) : null,
        ratingLabel:
          item.reviewsCount && item.reviewsCount > 0
            ? `${(item.averageRating ?? 0).toFixed(1)} (${item.reviewsCount})`
            : 'Chưa có',
        brandCategoryLabel:
          [item.brand?.name, item.category?.name].filter(Boolean).join(' • ') ||
          'AP Sports',
        stockLabel: hasVariants
          ? inStock
            ? `Còn ${stock} sản phẩm`
            : 'Hết hàng'
          : 'Xem chi tiết',
        inStock,
        hasVariants,
        weightLabel: item.weight ? `${item.weight} gram` : 'Tiêu chuẩn (500g)',
        colorsLabel: extractDistinctMobileVariantValues(item, 'color'),
        sizesLabel: extractDistinctMobileVariantValues(item, 'size'),
      };
    });
  }, [compareItems]);

  // Chuẩn hóa sẵn danh sách dòng thông số kỹ thuật và cờ khác biệt giữa các sản phẩm
  const specRows = useMemo<MobileCompareSpecRow[]>(() => {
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
    compareNamesPreview,
    maxCompareItems: MAX_COMPARE_ITEMS,
    isModalVisible,
    loadingDetails,
    specificationKeys,
    isInCompare,
    handleToggleCompare,
    handleRemoveCompareItem,
    handleClearCompareAll,
    openCompareModal,
    closeCompareModal,
  };
}
