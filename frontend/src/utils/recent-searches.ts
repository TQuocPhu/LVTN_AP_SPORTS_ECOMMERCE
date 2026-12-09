/**
 * Khóa lưu trữ lịch sử từ khóa tìm kiếm gần đây trong localStorage.
 */
export const RECENT_SEARCHES_STORAGE_KEY = 'apsports_recent_search_keywords';

/**
 * Sự kiện đồng bộ lịch sử tìm kiếm giữa các thành phần trong cùng tab (VD: Navbar desktop & mobile drawer).
 */
export const RECENT_SEARCHES_EVENT = 'recent_searches_updated';

/**
 * Giới hạn tối đa số từ khóa lịch sử lưu trữ (đồng bộ với chuẩn Google Dropdown).
 */
export const MAX_RECENT_SEARCHES = 8;

function sanitizeKeyword(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw.replace(/\s+/g, ' ').trim();
  if (normalized.length < 2 || normalized.length > 80) return null;
  return normalized;
}

function notifyRecentSearchesChanged(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(RECENT_SEARCHES_EVENT));
}

/**
 * Đọc danh sách từ khóa tìm kiếm gần đây an toàn từ localStorage.
 */
export function getRecentSearches(): string[] {
  if (typeof window === 'undefined') return [];

  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const seen = new Set<string>();
    const result: string[] = [];
    for (const item of parsed) {
      const cleaned = sanitizeKeyword(item);
      if (!cleaned) continue;
      const lowerKey = cleaned.toLowerCase();
      if (!seen.has(lowerKey)) {
        seen.add(lowerKey);
        result.push(cleaned);
      }
      if (result.length >= MAX_RECENT_SEARCHES) break;
    }
    return result;
  } catch {
    return [];
  }
}

/**
 * Thêm một từ khóa tìm kiếm vào đầu lịch sử (chống trùng không phân biệt hoa thường).
 */
export function saveRecentSearch(keyword: string): string[] {
  const cleaned = sanitizeKeyword(keyword);
  if (typeof window === 'undefined' || !cleaned) {
    return getRecentSearches();
  }

  try {
    const current = getRecentSearches();
    const targetLower = cleaned.toLowerCase();
    const nextList = [
      cleaned,
      ...current.filter((item) => item.toLowerCase() !== targetLower),
    ].slice(0, MAX_RECENT_SEARCHES);

    window.localStorage.setItem(RECENT_SEARCHES_STORAGE_KEY, JSON.stringify(nextList));
    notifyRecentSearchesChanged();
    return nextList;
  } catch {
    return [];
  }
}

/**
 * Xóa một từ khóa cụ thể khỏi lịch sử tìm kiếm (khi bấm nút × từng dòng).
 */
export function removeRecentSearch(keyword: string): string[] {
  if (typeof window === 'undefined') return [];

  try {
    const targetLower = keyword.trim().toLowerCase();
    const nextList = getRecentSearches().filter(
      (item) => item.toLowerCase() !== targetLower
    );
    window.localStorage.setItem(RECENT_SEARCHES_STORAGE_KEY, JSON.stringify(nextList));
    notifyRecentSearchesChanged();
    return nextList;
  } catch {
    return [];
  }
}

/**
 * Xóa toàn bộ lịch sử từ khóa tìm kiếm trên trình duyệt hiện tại.
 */
export function clearRecentSearches(): string[] {
  if (typeof window === 'undefined') return [];

  try {
    window.localStorage.removeItem(RECENT_SEARCHES_STORAGE_KEY);
    notifyRecentSearchesChanged();
    return [];
  } catch {
    return [];
  }
}
