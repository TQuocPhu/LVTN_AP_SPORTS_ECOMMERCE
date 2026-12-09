'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  RECENT_SEARCHES_EVENT,
  RECENT_SEARCHES_STORAGE_KEY,
  getRecentSearches,
  saveRecentSearch,
  removeRecentSearch,
  clearRecentSearches,
} from '@/utils/recent-searches';

export interface UseNavbarSearchBarProps {
  onSearchSubmit?: () => void;
}

/**
 * Custom Hook quản lý trạng thái nhập liệu, dropdown lịch sử tìm kiếm kiểu Google
 * và điều hướng tìm kiếm trên Navbar.
 * Tuân thủ quy chuẩn Layer Architecture (Component -> Hook -> Controller -> Service).
 */
export function useNavbarSearchBar({ onSearchSubmit }: UseNavbarSearchBarProps = {}) {
  const [keyword, setKeyword] = useState('');
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const containerRef = useRef<HTMLFormElement | null>(null);
  const router = useRouter();

  // Đồng bộ lịch sử tìm kiếm từ localStorage
  const syncRecentSearches = useCallback(() => {
    setRecentSearches(getRecentSearches());
  }, []);

  useEffect(() => {
    syncRecentSearches();

    const handleLocalUpdate = () => syncRecentSearches();
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === RECENT_SEARCHES_STORAGE_KEY || event.key === null) {
        syncRecentSearches();
      }
    };

    window.addEventListener(RECENT_SEARCHES_EVENT, handleLocalUpdate);
    window.addEventListener('storage', handleStorageChange);

    return () => {
      window.removeEventListener(RECENT_SEARCHES_EVENT, handleLocalUpdate);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [syncRecentSearches]);

  // Tự động đóng dropdown khi click ra ngoài hoặc bấm Escape
  useEffect(() => {
    if (!isDropdownOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsDropdownOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsDropdownOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDropdownOpen]);

  // Lọc gợi ý lịch sử khớp chuỗi đang gõ (kiểu Google suggestions)
  const filteredRecentSearches = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (!q) return recentSearches;
    return recentSearches.filter((item) => item.toLowerCase().includes(q));
  }, [keyword, recentSearches]);

  const navigateWithQuery = useCallback(
    (query: string) => {
      const cleaned = query.trim();
      if (cleaned.length < 2) return;
      const updated = saveRecentSearch(cleaned);
      setRecentSearches(updated);
      setIsDropdownOpen(false);
      router.push(`/search?keyword=${encodeURIComponent(cleaned)}`);
      if (onSearchSubmit) {
        onSearchSubmit();
      }
    },
    [router, onSearchSubmit]
  );

  const handleSearch = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      navigateWithQuery(keyword);
    },
    [keyword, navigateWithQuery]
  );

  const handleFocusInput = useCallback(() => {
    syncRecentSearches();
    setIsDropdownOpen(true);
  }, [syncRecentSearches]);

  const handleSelectHistory = useCallback(
    (term: string) => {
      setKeyword(term);
      navigateWithQuery(term);
    },
    [navigateWithQuery]
  );

  const handleRemoveHistoryItem = useCallback(
    (e: React.MouseEvent, term: string) => {
      e.preventDefault();
      e.stopPropagation();
      const updated = removeRecentSearch(term);
      setRecentSearches(updated);
    },
    []
  );

  const handleClearAllHistory = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const updated = clearRecentSearches();
    setRecentSearches(updated);
  }, []);

  const handleClear = useCallback(() => {
    setKeyword('');
    setIsDropdownOpen(true);
  }, []);

  const handleKeywordChange = useCallback(
    (value: string) => {
      setKeyword(value);
      syncRecentSearches();
      setIsDropdownOpen(true);
    },
    [syncRecentSearches]
  );

  const handleFillHistoryKeyword = useCallback((e: React.MouseEvent, term: string) => {
    e.preventDefault();
    setKeyword(term);
  }, []);

  const handlePickHistoryKeyword = useCallback(
    (e: React.MouseEvent, term: string) => {
      e.preventDefault();
      handleSelectHistory(term);
    },
    [handleSelectHistory]
  );

  const showDropdown = isDropdownOpen && filteredRecentSearches.length > 0;

  return {
    containerRef,
    keyword,
    recentSearches,
    filteredRecentSearches,
    isDropdownOpen,
    showDropdown,
    handleSearch,
    handleFocusInput,
    handleKeywordChange,
    handleFillHistoryKeyword,
    handlePickHistoryKeyword,
    handleSelectHistory,
    handleRemoveHistoryItem,
    handleClearAllHistory,
    handleClear,
  };
}
