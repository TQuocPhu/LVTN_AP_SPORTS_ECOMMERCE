'use client';

import { Trash2 } from 'lucide-react';
import { useRecentlyViewedProducts } from '@/hooks/useRecentlyViewedProducts';
import { ProductShowcaseSection } from '@/components/customer/home/ProductShowcaseSection';

/**
 * Khối "SẢN PHẨM BẠN VỪA XEM" hiển thị trên Trang chủ Khách hàng.
 * Tuân thủ nghiêm ngặt kiến trúc Layer Architecture:
 * - Không chứa useState, useEffect hay logic lưu trữ trực tiếp.
 * - Tự động ẩn hoàn toàn nếu khách chưa xem sản phẩm nào để giữ layout Trang chủ gọn gàng.
 */
export default function RecentlyViewedProducts() {
  const { products, isReady, clearHistory } = useRecentlyViewedProducts({ limit: 8 });

  // Chỉ hiển thị khi trình duyệt đã đọc xong localStorage và có ít nhất 1 sản phẩm đã xem
  if (!isReady || products.length === 0) {
    return null;
  }

  return (
    <ProductShowcaseSection
      subtitle="LỊCH SỬ XEM GẦN ĐÂY"
      title="SẢN PHẨM BẠN VỪA XEM"
      viewAllHref="/products"
      viewAllLabel="KHÁM PHÁ THÊM"
      emptyText="Chưa có sản phẩm vừa xem."
      products={products}
      loading={false}
      skeletonCount={4}
      accentColor="orange"
      headerAction={
        <button
          type="button"
          onClick={clearHistory}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors hover:border-rose-500/50 hover:text-rose-500"
          style={{
            backgroundColor: 'var(--card-bg)',
            borderColor: 'var(--bg-border)',
            color: 'var(--text-muted)',
          }}
          title="Xóa toàn bộ lịch sử sản phẩm vừa xem"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Xóa lịch sử xem</span>
        </button>
      }
    />
  );
}
