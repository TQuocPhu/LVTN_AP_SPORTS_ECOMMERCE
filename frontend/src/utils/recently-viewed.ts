import { Product } from '@/types/product';

/**
 * Khóa lưu trữ danh sách sản phẩm vừa xem trong localStorage (phía Khách hàng).
 */
export const RECENTLY_VIEWED_STORAGE_KEY = 'apsports_recently_viewed_products';

/**
 * Tên sự kiện đồng bộ giữa các thành phần trong cùng tab trình duyệt
 * khi lịch sử xem sản phẩm được cập nhật hoặc xóa.
 */
export const RECENTLY_VIEWED_EVENT = 'recently_viewed_updated';

/**
 * Giới hạn tối đa số lượng sản phẩm vừa xem lưu trong trình duyệt.
 */
export const MAX_RECENTLY_VIEWED_ITEMS = 8;

/**
 * Kiểm tra an toàn một phần tử đọc từ localStorage có hợp lệ với kiểu Product hay không.
 * Chống lỗi runtime nếu dữ liệu trình duyệt bị sửa thủ công hoặc sai định dạng.
 */
function isValidProductSummary(item: unknown): item is Product {
  if (!item || typeof item !== 'object') return false;
  const candidate = item as Record<string, unknown>;
  return (
    typeof candidate.id === 'number' &&
    Number.isFinite(candidate.id) &&
    candidate.id > 0 &&
    typeof candidate.name === 'string' &&
    candidate.name.trim().length > 0 &&
    typeof candidate.slug === 'string' &&
    candidate.slug.trim().length > 0 &&
    typeof candidate.price === 'number' &&
    Number.isFinite(candidate.price)
  );
}

/**
 * Rút gọn dữ liệu chi tiết sản phẩm thành bản tóm tắt chuẩn kiểu Product
 * để tiết kiệm dung lượng localStorage (không lưu mô tả dài hay mảng thông số lớn).
 */
function toCompactProductSummary(product: Product): Product {
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    price: product.price,
    originalPrice: product.originalPrice,
    rating: product.rating ?? 0,
    reviewsCount: product.reviewsCount ?? 0,
    totalStock: product.totalStock ?? 0,
    stock: product.stock,
    status: product.status || 'in_stock',
    unit: product.unit || 'Cái',
    weight: product.weight,
    mainImage: product.mainImage,
    primaryCategoryId: product.primaryCategoryId,
    primaryCategoryName: product.primaryCategoryName,
    categories: Array.isArray(product.categories) ? product.categories.slice(0, 2) : [],
    variantCount: product.variantCount ?? 0,
    createdAt: product.createdAt || '',
    updatedAt: product.updatedAt || '',
  };
}

/**
 * Phát sự kiện nội bộ giúp mọi hook `useRecentlyViewedProducts` đồng bộ danh sách ngay lập tức.
 */
function notifyRecentlyViewedChanged(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(RECENTLY_VIEWED_EVENT));
}

/**
 * Đọc danh sách sản phẩm vừa xem từ localStorage an toàn.
 * Trả về mảng rỗng nếu chạy trên server (SSR), dữ liệu hỏng hoặc không hợp lệ.
 */
export function getRecentlyViewedProducts(): Product[] {
  if (typeof window === 'undefined') return [];

  try {
    const raw = window.localStorage.getItem(RECENTLY_VIEWED_STORAGE_KEY);
    if (!raw) return [];

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    // Lọc bỏ các phần tử hỏng và giới hạn đúng MAX_RECENTLY_VIEWED_ITEMS
    return parsed.filter(isValidProductSummary).slice(0, MAX_RECENTLY_VIEWED_ITEMS);
  } catch {
    return [];
  }
}

/**
 * Ghi nhận một sản phẩm vừa xem vào đầu danh sách lịch sử (loại trùng theo id, tối đa 8 món).
 */
export function recordRecentlyViewedProduct(product: Product | null | undefined): void {
  if (typeof window === 'undefined' || !product || !isValidProductSummary(product)) {
    return;
  }

  try {
    const compactProduct = toCompactProductSummary(product);
    const currentList = getRecentlyViewedProducts();

    // Đưa sản phẩm mới xem lên đầu danh sách và loại bỏ bản ghi cũ nếu trùng ID
    const nextList = [
      compactProduct,
      ...currentList.filter((item) => item.id !== compactProduct.id),
    ].slice(0, MAX_RECENTLY_VIEWED_ITEMS);

    window.localStorage.setItem(RECENTLY_VIEWED_STORAGE_KEY, JSON.stringify(nextList));
    notifyRecentlyViewedChanged();
  } catch {
    // Bỏ qua an toàn nếu trình duyệt chặn localStorage hoặc bộ nhớ trình duyệt đầy
  }
}

/**
 * Xóa toàn bộ lịch sử sản phẩm đã xem trên trình duyệt hiện tại.
 */
export function clearRecentlyViewedProducts(): void {
  if (typeof window === 'undefined') return;

  try {
    window.localStorage.removeItem(RECENTLY_VIEWED_STORAGE_KEY);
    notifyRecentlyViewedChanged();
  } catch {
    // Bỏ qua an toàn nếu localStorage không khả dụng
  }
}
