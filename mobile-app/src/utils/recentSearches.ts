import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Khóa lưu trữ lịch sử từ khóa tìm kiếm gần đây trong AsyncStorage (Mobile App).
 */
export const RECENT_SEARCHES_STORAGE_KEY = '@apsports_recent_searches';

/**
 * Giới hạn tối đa số từ khóa lịch sử lưu trữ (đồng bộ Web).
 */
export const MAX_RECENT_SEARCHES = 8;

function sanitizeKeyword(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw.replace(/\s+/g, ' ').trim();
  if (normalized.length < 2 || normalized.length > 80) return null;
  return normalized;
}

/**
 * Đọc danh sách từ khóa tìm kiếm gần đây an toàn từ AsyncStorage.
 */
export async function getRecentSearches(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(RECENT_SEARCHES_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const seen = new Set<string>();
    const result: string[] = [];
    for (const item of parsed) {
      const cleaned = sanitizeKeyword(item);
      if (!cleaned) continue;
      const lower = cleaned.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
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
 * Lưu một từ khóa tìm kiếm hợp lệ vào đầu danh sách lịch sử trên Mobile App.
 */
export async function saveRecentSearch(keyword: string): Promise<string[]> {
  const cleaned = sanitizeKeyword(keyword);
  if (!cleaned) {
    return getRecentSearches();
  }

  try {
    const current = await getRecentSearches();
    const targetLower = cleaned.toLowerCase();
    const nextList = [
      cleaned,
      ...current.filter((item) => item.toLowerCase() !== targetLower),
    ].slice(0, MAX_RECENT_SEARCHES);

    await AsyncStorage.setItem(RECENT_SEARCHES_STORAGE_KEY, JSON.stringify(nextList));
    return nextList;
  } catch {
    return [];
  }
}

/**
 * Xóa một từ khóa cụ thể khỏi lịch sử tìm kiếm (nút × từng dòng).
 */
export async function removeRecentSearch(keyword: string): Promise<string[]> {
  try {
    const targetLower = keyword.trim().toLowerCase();
    const current = await getRecentSearches();
    const nextList = current.filter((item) => item.toLowerCase() !== targetLower);
    await AsyncStorage.setItem(RECENT_SEARCHES_STORAGE_KEY, JSON.stringify(nextList));
    return nextList;
  } catch {
    return [];
  }
}

/**
 * Xóa toàn bộ lịch sử từ khóa tìm kiếm trên Mobile App.
 */
export async function clearRecentSearches(): Promise<string[]> {
  try {
    await AsyncStorage.removeItem(RECENT_SEARCHES_STORAGE_KEY);
    return [];
  } catch {
    return [];
  }
}
