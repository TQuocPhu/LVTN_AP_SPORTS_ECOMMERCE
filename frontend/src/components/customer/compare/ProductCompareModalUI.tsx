'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  X,
  Scale,
  Star,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ExternalLink,
  Trash2,
} from 'lucide-react';
import { CompareDisplayItem, CompareSpecRow } from '@/hooks/useProductCompare';

interface ProductCompareModalUIProps {
  isOpen: boolean;
  items: CompareDisplayItem[];
  loadingDetails: boolean;
  specRows: CompareSpecRow[];
  onRemoveItem: (id: number) => void;
  onClearAll: () => void;
  onClose: () => void;
}

/**
 * Pure UI Modal bảng đối chiếu thông số kỹ thuật tối đa 3 sản phẩm.
 * Tuân thủ Layer Architecture: Không chứa hàm xử lý logic, useState hay useEffect.
 * Hỗ trợ đầy đủ Dark/Light mode của trang Khách hàng.
 */
export function ProductCompareModalUI({
  isOpen,
  items,
  loadingDetails,
  specRows,
  onRemoveItem,
  onClearAll,
  onClose,
}: ProductCompareModalUIProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 w-full max-w-5xl rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh] transition-colors">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 border border-orange-200 dark:border-orange-800 flex items-center justify-center">
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-black text-base uppercase tracking-tight">
                So Sánh Thông Số Sản Phẩm ({items.length}/3)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Đối chiếu trực tiếp giá bán, đánh giá, biến thể &amp; thông số kỹ thuật
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {items.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xóa tất cả</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              aria-label="Đóng bảng so sánh"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body Table */}
        <div className="flex-1 overflow-auto p-6">
          {loadingDetails && (
            <div className="mb-4 flex items-center gap-2 text-xs font-bold text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-800/60 px-3.5 py-2 rounded-xl">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Đang đồng bộ thông số kỹ thuật chi tiết mới nhất...</span>
            </div>
          )}

          {items.length === 0 ? (
            <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
              Chưa có sản phẩm nào trong khay so sánh.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-xs">
                <thead>
                  <tr>
                    <th className="w-44 p-3 text-left align-top border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-black uppercase text-slate-500 dark:text-slate-400">
                      Tiêu Chí Đối Chiếu
                    </th>
                    {items.map((item) => (
                      <th
                        key={item.id}
                        className="p-4 text-left align-top border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 relative min-w-[210px]"
                      >
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.id)}
                          className="absolute top-2.5 right-2.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
                          title="Gỡ sản phẩm khỏi so sánh"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>

                        <Link
                          href={`/products/${item.slug}`}
                          onClick={onClose}
                          className="group block space-y-2.5 pr-6"
                        >
                          <div className="relative w-24 h-24 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 mx-auto">
                            {item.mainImage ? (
                              <Image
                                src={item.mainImage}
                                alt={item.name}
                                fill
                                sizes="96px"
                                className="object-cover group-hover:scale-105 transition-transform"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-slate-400 text-[10px]">
                                Không có ảnh
                              </div>
                            )}
                          </div>
                          <div className="text-center space-y-1">
                            <span className="inline-block px-2 py-0.5 rounded-md bg-orange-50 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 text-[10px] font-bold">
                              {item.categoryLabel}
                            </span>
                            <p className="font-extrabold text-sm text-slate-900 dark:text-white group-hover:text-orange-500 line-clamp-2">
                              {item.name}
                            </p>
                          </div>
                        </Link>
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {/* Giá bán */}
                  <tr>
                    <td className="p-3 border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 font-bold text-slate-700 dark:text-slate-300">
                      Giá Bán Hiện Tại
                    </td>
                    {items.map((item) => (
                      <td
                        key={`price-${item.id}`}
                        className="p-3 border border-slate-200 dark:border-slate-800 text-center"
                      >
                        <div className="text-base font-black text-orange-600 dark:text-orange-400">
                          {item.formattedPrice}
                        </div>
                        {item.formattedOriginalPrice && (
                          <div className="text-[11px] line-through text-slate-400">
                            {item.formattedOriginalPrice}
                          </div>
                        )}
                      </td>
                    ))}
                  </tr>

                  {/* Đánh giá */}
                  <tr>
                    <td className="p-3 border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 font-bold text-slate-700 dark:text-slate-300">
                      Đánh Giá Khách Hàng
                    </td>
                    {items.map((item) => (
                      <td
                        key={`rating-${item.id}`}
                        className="p-3 border border-slate-200 dark:border-slate-800 text-center"
                      >
                        <div className="inline-flex items-center gap-1 font-bold text-slate-800 dark:text-slate-200">
                          <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                          <span>{item.ratingLabel}</span>
                        </div>
                      </td>
                    ))}
                  </tr>

                  {/* Tình trạng kho */}
                  <tr>
                    <td className="p-3 border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 font-bold text-slate-700 dark:text-slate-300">
                      Tồn Kho &amp; Trạng Thái
                    </td>
                    {items.map((item) => (
                      <td
                        key={`stock-${item.id}`}
                        className="p-3 border border-slate-200 dark:border-slate-800 text-center"
                      >
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            item.inStock
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400'
                              : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-400'
                          }`}
                        >
                          {item.inStock ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <AlertCircle className="w-3 h-3" />
                          )}
                          <span>{item.stockLabel}</span>
                        </span>
                      </td>
                    ))}
                  </tr>

                  {/* Trọng lượng */}
                  <tr>
                    <td className="p-3 border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 font-bold text-slate-700 dark:text-slate-300">
                      Trọng Lượng
                    </td>
                    {items.map((item) => (
                      <td
                        key={`weight-${item.id}`}
                        className="p-3 border border-slate-200 dark:border-slate-800 text-center font-medium text-slate-700 dark:text-slate-200"
                      >
                        {item.weightLabel}
                      </td>
                    ))}
                  </tr>

                  {/* Màu sắc & Kích thước */}
                  <tr>
                    <td className="p-3 border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 font-bold text-slate-700 dark:text-slate-300">
                      Màu Sắc Hiện Có
                    </td>
                    {items.map((item) => (
                      <td
                        key={`color-${item.id}`}
                        className="p-3 border border-slate-200 dark:border-slate-800 text-center text-slate-700 dark:text-slate-200"
                      >
                        {item.colorsLabel}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3 border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 font-bold text-slate-700 dark:text-slate-300">
                      Kích Thước / Size
                    </td>
                    {items.map((item) => (
                      <td
                        key={`size-${item.id}`}
                        className="p-3 border border-slate-200 dark:border-slate-800 text-center text-slate-700 dark:text-slate-200"
                      >
                        {item.sizesLabel}
                      </td>
                    ))}
                  </tr>

                  {/* Các thông số kỹ thuật động từ DB (specifications) */}
                  {specRows.map((row) => (
                    <tr
                      key={`spec-${row.key}`}
                      className={
                        row.hasDifference
                          ? 'bg-amber-50/40 dark:bg-amber-950/15'
                          : undefined
                      }
                    >
                      <td className="p-3 border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 font-bold text-slate-700 dark:text-slate-300">
                        {row.key}
                      </td>
                      {row.values.map((cell) => (
                        <td
                          key={`spec-${row.key}-${cell.productId}`}
                          className="p-3 border border-slate-200 dark:border-slate-800 text-center font-medium text-slate-700 dark:text-slate-200"
                        >
                          {cell.value}
                        </td>
                      ))}
                    </tr>
                  ))}

                  {/* Hành động mở trang chi tiết */}
                  <tr>
                    <td className="p-3 border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 font-bold text-slate-700 dark:text-slate-300">
                      Thao Tác
                    </td>
                    {items.map((item) => (
                      <td
                        key={`action-${item.id}`}
                        className="p-3 border border-slate-200 dark:border-slate-800 text-center"
                      >
                        <Link
                          href={`/products/${item.slug}`}
                          onClick={onClose}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs transition-all shadow-xs"
                        >
                          <span>Xem Chi Tiết</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
