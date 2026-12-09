import { Product, ProductDetail, ProductVariant } from '@/types/product';

export const COMPARE_STORAGE_KEY = 'apsports_compare_products';
export const COMPARE_EVENT = 'product_compare_updated';
export const MAX_COMPARE_ITEMS = 3;

export interface CompareProductItem {
  id: number;
  name: string;
  slug: string;
  price: number;
  originalPrice?: number;
  rating?: number;
  reviewsCount?: number;
  totalStock: number;
  stock?: number;
  status: string;
  unit: string;
  weight?: number;
  mainImage?: string;
  primaryCategoryName?: string;
  specifications?: Record<string, string>;
  variants?: ProductVariant[];
  detailsLoaded?: boolean;
}

function isValidCompareItem(raw: unknown): raw is CompareProductItem {
  if (!raw || typeof raw !== 'object') return false;
  const c = raw as Record<string, unknown>;
  return (
    typeof c.id === 'number' &&
    Number.isFinite(c.id) &&
    c.id > 0 &&
    typeof c.name === 'string' &&
    c.name.trim().length > 0 &&
    typeof c.slug === 'string' &&
    c.slug.trim().length > 0 &&
    typeof c.price === 'number' &&
    Number.isFinite(c.price)
  );
}

/**
 * Chuẩn hóa Product hoặc ProductDetail thành bản ghi so sánh gọn nhẹ, an toàn cho localStorage.
 */
export function toCompareItem(
  product: Product | ProductDetail | CompareProductItem
): CompareProductItem {
  const detail = product as Partial<ProductDetail>;
  const prod = product as Partial<Product>;
  const existing = product as Partial<CompareProductItem>;

  const hasSpecs = Boolean(
    detail.specifications && Object.keys(detail.specifications).length > 0
  );
  const hasVariants = Boolean(detail.variants && detail.variants.length > 0);

  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    price: product.price,
    originalPrice: product.originalPrice,
    rating: product.rating ?? 0,
    reviewsCount: product.reviewsCount ?? 0,
    totalStock: product.totalStock ?? product.stock ?? 0,
    stock: product.stock,
    status: product.status || 'in_stock',
    unit: product.unit || 'Cái',
    weight: product.weight,
    mainImage: product.mainImage,
    primaryCategoryName:
      product.primaryCategoryName ||
      prod.categories?.[0]?.name ||
      'AP Sports',
    specifications: detail.specifications || existing.specifications,
    variants: detail.variants || existing.variants,
    detailsLoaded: Boolean(existing.detailsLoaded || hasSpecs || hasVariants),
  };
}

function notifyCompareChanged(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(COMPARE_EVENT));
}

export function getCompareProducts(): CompareProductItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(COMPARE_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidCompareItem).slice(0, MAX_COMPARE_ITEMS);
  } catch {
    return [];
  }
}

function writeCompareProducts(list: CompareProductItem[]): CompareProductItem[] {
  const safeList = list.slice(0, MAX_COMPARE_ITEMS);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(COMPARE_STORAGE_KEY, JSON.stringify(safeList));
      notifyCompareChanged();
    } catch {
      // Bỏ qua nếu bộ nhớ trình duyệt đầy
    }
  }
  return safeList;
}

export type ToggleCompareResult = {
  items: CompareProductItem[];
  status: 'added' | 'removed' | 'limit_reached';
};

/**
 * Thêm hoặc bỏ một sản phẩm khỏi khay so sánh (giới hạn tối đa 3 sản phẩm).
 */
export function toggleCompareProduct(
  product: Product | ProductDetail | CompareProductItem
): ToggleCompareResult {
  const current = getCompareProducts();
  const exists = current.some((item) => item.id === product.id);

  if (exists) {
    const next = writeCompareProducts(current.filter((item) => item.id !== product.id));
    return { items: next, status: 'removed' };
  }

  if (current.length >= MAX_COMPARE_ITEMS) {
    return { items: current, status: 'limit_reached' };
  }

  const next = writeCompareProducts([...current, toCompareItem(product)]);
  return { items: next, status: 'added' };
}

export function removeCompareProduct(productId: number): CompareProductItem[] {
  const next = getCompareProducts().filter((item) => item.id !== productId);
  return writeCompareProducts(next);
}

export function clearCompareProducts(): CompareProductItem[] {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(COMPARE_STORAGE_KEY);
      notifyCompareChanged();
    } catch {
      // Bỏ qua
    }
  }
  return [];
}

/**
 * Cập nhật thông số chi tiết đầy đủ (specifications & variants) sau khi gọi API chi tiết sản phẩm.
 */
export function mergeCompareProductDetails(
  details: ProductDetail[]
): CompareProductItem[] {
  if (!details.length) return getCompareProducts();
  const map = new Map<number, ProductDetail>();
  details.forEach((d) => map.set(d.id, d));

  const updated = getCompareProducts().map((item) => {
    const full = map.get(item.id);
    if (!full) return item;
    return {
      ...toCompareItem(full),
      detailsLoaded: true,
    };
  });

  return writeCompareProducts(updated);
}
