'use client';

import React from 'react';
import { Trash2 } from 'lucide-react';
import { useRecentlyViewedProducts } from '@/hooks/useRecentlyViewedProducts';
import { CustomerProductCard } from '@/components/customer/product/CustomerProductCard';

interface ProductRecentlyViewedSectionProps {
  /** ID sản phẩm hiện tại đang mở xem để tự động loại trừ khỏi danh sách vừa xem */
  currentProductId: number;
}

/**
 * Khối "Sản Phẩm Bạn Vừa Xem" trên Trang Chi Tiết Sản Phẩm (`/products/[slug]`).
 * Tuân thủ nghiêm ngặt kiến trúc Layer Architecture:
 * - Pure UI Component gọi hook `useRecentlyViewedProducts`, không chứa useState/useEffect.
 * - Phối màu Dark/Light chuẩn đồng bộ với khối Sản Phẩm Tương Tự bên trên.
 */
export function ProductRecentlyViewedSection({
  currentProductId,
}: ProductRecentlyViewedSectionProps) {
  const { products, isReady, clearHistory } = useRecentlyViewedProducts({
    excludeProductId: currentProductId,
    limit: 5,
  });

  // Ẩn hoàn toàn nếu chưa sẵn sàng hoặc không còn sản phẩm vừa xem nào khác sản phẩm đang mở
  if (!isReady || products.length === 0) {
    return null;
  }

  return (
    <section id="recently-viewed-products-section" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h3 className="text-xl font-black text-slate-900 dark:text-white uppercase tracking-tight">
            Sản Phẩm Bạn Vừa Xem
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Các sản phẩm bạn đã ghé xem gần đây trên thiết bị này
          </p>
        </div>

        <button
          type="button"
          onClick={clearHistory}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-rose-500 dark:text-slate-400 dark:hover:text-rose-400 transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Xóa lịch sử xem</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6">
        {products.map((viewedProd) => (
          <CustomerProductCard key={viewedProd.id} product={viewedProd} />
        ))}
      </div>
    </section>
  );
}
