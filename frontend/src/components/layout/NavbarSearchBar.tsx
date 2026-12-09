'use client';

import { Search, X, Clock, ArrowUpLeft } from 'lucide-react';
import { useNavbarSearchBar } from '@/hooks/useNavbarSearchBar';

interface NavbarSearchBarProps {
  className?: string;
  onSearchSubmit?: () => void;
}

/**
 * Component hiển thị ô tìm kiếm sản phẩm trên thanh điều hướng Navbar kèm Dropdown Lịch sử kiểu Google.
 * Tuân thủ Layer Architecture: Chỉ render UI thuần, toàn bộ logic & sự kiện nằm trong useNavbarSearchBar.
 */
export default function NavbarSearchBar({
  className,
  onSearchSubmit,
}: NavbarSearchBarProps) {
  const {
    containerRef,
    keyword,
    filteredRecentSearches,
    showDropdown,
    handleSearch,
    handleFocusInput,
    handleKeywordChange,
    handleFillHistoryKeyword,
    handlePickHistoryKeyword,
    handleRemoveHistoryItem,
    handleClearAllHistory,
    handleClear,
  } = useNavbarSearchBar({
    onSearchSubmit,
  });

  return (
    <form
      ref={containerRef}
      onSubmit={handleSearch}
      className={`relative flex items-center transition-all ${
        className || 'w-full sm:w-56 lg:w-64 xl:w-72'
      }`}
    >
      <div
        className={`ap-searchbar relative w-full flex items-center border focus-within:border-orange-500/70 focus-within:ring-2 focus-within:ring-orange-500/20 px-4 py-2 transition-all shadow-inner ${
          showDropdown ? 'rounded-t-2xl rounded-b-none' : 'rounded-2xl'
        }`}
      >
        <Search className="w-4 h-4 sm:w-5 sm:h-5 text-slate-400 shrink-0 mr-2.5 transition-colors" />
        <input
          type="text"
          value={keyword}
          onFocus={handleFocusInput}
          onChange={(e) => handleKeywordChange(e.target.value)}
          placeholder="Tìm kiếm dụng cụ, giày đá bóng,..."
          suppressHydrationWarning
          aria-autocomplete="list"
          className="w-full bg-transparent text-xs sm:text-sm font-medium focus:outline-none"
        />
        {keyword && (
          <button
            type="button"
            onClick={handleClear}
            className="p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors shrink-0 ml-1.5 cursor-pointer"
            title="Xóa từ khóa"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Dropdown Lịch sử tìm kiếm kiểu Google (hỗ trợ Dark/Light mode) */}
      {showDropdown && (
        <div className="absolute left-0 right-0 top-full z-50 rounded-b-2xl border border-t-0 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between px-3.5 py-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Tìm kiếm gần đây
            </span>
            <button
              type="button"
              onMouseDown={handleClearAllHistory}
              className="text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
            >
              Xóa tất cả
            </button>
          </div>

          <ul className="max-h-72 overflow-y-auto divide-y divide-slate-100/80 dark:divide-slate-800/80">
            {filteredRecentSearches.map((term) => (
              <li
                key={term}
                className="group flex items-center justify-between gap-2 px-3.5 py-2.5 hover:bg-orange-50/70 dark:hover:bg-slate-800/80 transition-colors"
              >
                <button
                  type="button"
                  onMouseDown={(e) => handlePickHistoryKeyword(e, term)}
                  className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
                >
                  <Clock className="w-4 h-4 text-slate-400 dark:text-slate-500 group-hover:text-orange-500 shrink-0 transition-colors" />
                  <span className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 truncate group-hover:text-orange-600 dark:group-hover:text-orange-400">
                    {term}
                  </span>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onMouseDown={(e) => handleFillHistoryKeyword(e, term)}
                    className="p-1 rounded-md text-slate-400 hover:text-orange-500 hover:bg-slate-100 dark:hover:bg-slate-700/60 transition-colors cursor-pointer"
                    title="Điền từ khóa vào ô tìm kiếm"
                  >
                    <ArrowUpLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => handleRemoveHistoryItem(e, term)}
                    className="p-1 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
                    title="Xóa khỏi lịch sử tìm kiếm"
                    aria-label={`Xóa ${term}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </form>
  );
}
