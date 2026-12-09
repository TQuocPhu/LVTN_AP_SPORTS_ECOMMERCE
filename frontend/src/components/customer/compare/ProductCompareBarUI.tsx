'use client';

import React from 'react';
import Image from 'next/image';
import { Scale, X, ArrowRight, Trash2 } from 'lucide-react';
import { useProductCompare } from '@/hooks/useProductCompare';
import { ProductCompareModalUI } from './ProductCompareModalUI';

/**
 * Thanh nổi đáy màn hình cho tính năng So Sánh Sản Phẩm (tối đa 3 món).
 * Tự ẩn hoàn toàn khi chưa chọn sản phẩm hoặc đang ở trang quản trị /admin, /demo.
 * Tuân thủ Layer Architecture: Pure UI Component gọi hook `useProductCompare`.
 */
export default function ProductCompareBarUI() {
  const {
    compareItems,
    compareDisplayItems,
    specRows,
    isHiddenRoute,
    isModalOpen,
    loadingDetails,
    maxCompareItems,
    handleRemoveItem,
    handleClearAll,
    openCompareModal,
    closeCompareModal,
  } = useProductCompare();

  if (isHiddenRoute || compareItems.length === 0) {
    return null;
  }

  return (
    <>
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[45] w-[calc(100%-2rem)] max-w-4xl">
        <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 transition-colors">
          {/* Danh sách thumbnail thu gọn */}
          <div className="flex items-center gap-2.5 flex-wrap flex-1 min-w-0">
            <div className="hidden sm:flex items-center gap-1.5 text-xs font-black uppercase text-orange-600 dark:text-orange-400 mr-1">
              <Scale className="w-4 h-4" />
              <span>So sánh ({compareItems.length}/{maxCompareItems}):</span>
            </div>

            {compareItems.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-2 pl-1.5 pr-2 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 max-w-[180px]"
              >
                <div className="relative w-8 h-8 rounded-lg overflow-hidden bg-white dark:bg-slate-900 shrink-0 border border-slate-200 dark:border-slate-700">
                  {item.mainImage ? (
                    <Image
                      src={item.mainImage}
                      alt={item.name}
                      fill
                      sizes="32px"
                      className="object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[9px] text-slate-400">
                      SP
                    </div>
                  )}
                </div>
                <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
                  {item.name}
                </span>
                <button
                  type="button"
                  onClick={() => handleRemoveItem(item.id)}
                  className="p-0.5 text-slate-400 hover:text-rose-500 transition-colors cursor-pointer shrink-0"
                  title="Bỏ khỏi so sánh"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          {/* Nút hành động */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-rose-500 transition-colors cursor-pointer"
              title="Xóa hết danh sách so sánh"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Xóa hết</span>
            </button>

            <button
              type="button"
              onClick={openCompareModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-600 hover:from-orange-600 hover:to-amber-700 text-white font-extrabold text-xs shadow-md shadow-orange-500/20 transition-all cursor-pointer"
            >
              <Scale className="w-3.5 h-3.5" />
              <span>So Sánh Ngay ({compareItems.length})</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Modal Bảng đối chiếu chi tiết */}
      <ProductCompareModalUI
        isOpen={isModalOpen}
        items={compareDisplayItems}
        loadingDetails={loadingDetails}
        specRows={specRows}
        onRemoveItem={handleRemoveItem}
        onClearAll={handleClearAll}
        onClose={closeCompareModal}
      />
    </>
  );
}
