'use client';

import React from 'react';
import Link from 'next/link';
import { CustomerProductCard } from '@/components/customer/product/CustomerProductCard';
import { Product } from '@/types/product';
import { PackageX } from 'lucide-react';

interface ProductShowcaseSectionProps {
  subtitle: string;
  title: string;
  viewAllHref?: string;
  viewAllLabel?: string;
  emptyText: string;
  products: Product[];
  loading: boolean;
  skeletonCount?: number;
  accentColor?: 'orange' | 'emerald';
  /** Thành phần thao tác tùy chọn bên phải tiêu đề (ví dụ: nút Xóa lịch sử xem) */
  headerAction?: React.ReactNode;
}

/**
 * Component Pure UI dùng chung cho các khối trưng bày sản phẩm trên Trang chủ
 * (Trang Thiết Bị Nổi Bật & Trang Thiết Bị Mới Nhất).
 * Hỗ trợ đầy đủ chế độ Dark/Light mode thông qua hệ thống CSS variables.
 */
export function ProductShowcaseSection({
  subtitle,
  title,
  viewAllHref = '/products',
  viewAllLabel = 'XEM TOÀN BỘ CỬA HÀNG',
  emptyText,
  products,
  loading,
  skeletonCount = 8,
  accentColor = 'orange',
  headerAction,
}: ProductShowcaseSectionProps) {
  const isEmerald = accentColor === 'emerald';
  const pingClass = isEmerald ? 'bg-emerald-400' : 'bg-orange-400';
  const dotClass = isEmerald ? 'bg-emerald-500' : 'bg-orange-500';
  const labelColorClass = isEmerald ? 'text-emerald-500' : 'text-orange-500';

  return (
    <section
      className="py-16 border-t border-b transition-colors duration-300"
      style={{ backgroundColor: 'var(--bg-page)', borderColor: 'var(--bg-border)' }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div
          className="flex flex-col sm:flex-row sm:items-end justify-between mb-10 pb-4 border-b"
          style={{ borderColor: 'var(--bg-border)' }}
        >
          <div>
            <div className={`flex items-center space-x-2 ${labelColorClass} font-bold text-xs uppercase tracking-widest mb-1`}>
              <span className="relative flex h-2 w-2">
                <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${pingClass} opacity-75`} />
                <span className={`relative inline-flex rounded-full h-2 w-2 ${dotClass}`} />
              </span>
              <span>{subtitle}</span>
            </div>
            <h2
              className="text-2xl sm:text-4xl font-black uppercase tracking-tight"
              style={{ color: 'var(--text-primary)' }}
            >
              {title}
            </h2>
          </div>
          <div className="flex items-center gap-4 mt-4 sm:mt-0">
            {headerAction}
            {viewAllHref && viewAllLabel && (
              <Link
                href={viewAllHref}
                className="group text-sm font-bold text-orange-400 hover:text-orange-500 transition-all uppercase tracking-wider flex items-center gap-1.5"
              >
                <span>{viewAllLabel}</span>
                <span className="transition-transform duration-200 group-hover:translate-x-1">→</span>
              </Link>
            )}
          </div>
        </div>

        {/* Loading Skeleton */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {Array.from({ length: skeletonCount }).map((_, i) => (
              <div
                key={i}
                className="rounded-2xl p-4 animate-pulse h-[380px] flex flex-col justify-between border"
                style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--card-border)' }}
              >
                <div className="w-full h-48 rounded-xl mb-4" style={{ backgroundColor: 'var(--card-image-bg)' }} />
                <div className="h-4 rounded w-1/3 mb-2" style={{ backgroundColor: 'var(--bg-border)' }} />
                <div className="h-6 rounded w-3/4 mb-4" style={{ backgroundColor: 'var(--bg-border)' }} />
                <div className="flex justify-between items-center mt-auto">
                  <div className="h-6 rounded w-1/2" style={{ backgroundColor: 'var(--bg-border)' }} />
                  <div className="h-8 rounded-lg w-1/3" style={{ backgroundColor: 'var(--bg-border)' }} />
                </div>
              </div>
            ))}
          </div>
        ) : products.length > 0 ? (
          /* Product Cards Grid */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {products.map((prod) => (
              <CustomerProductCard key={prod.id} product={prod} />
            ))}
          </div>
        ) : (
          /* Empty State */
          <div
            className="text-center py-12 rounded-2xl border"
            style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--card-border)' }}
          >
            <PackageX className="w-12 h-12 text-slate-500 mx-auto mb-3" />
            <p className="text-sm font-medium" style={{ color: 'var(--text-muted)' }}>
              {emptyText}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
