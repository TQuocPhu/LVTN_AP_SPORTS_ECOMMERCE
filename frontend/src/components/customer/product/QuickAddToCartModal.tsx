"use client";

import React from "react";
import Image from "next/image";
import { X, Loader2, Minus, Plus } from "lucide-react";
import { Product, ProductVariant } from "@/types/product";
import { useQuickAddToCart } from "@/hooks/useQuickAddToCart";
import { parseVariantAttributes } from "@/hooks/useProductDetail";
import { toast } from "sonner";

function getVariantLabel(variant: ProductVariant): string {
  return (
    (variant.variantName
      ? variant.variantName.replace(/ \| /g, " - ")
      : Object.values(parseVariantAttributes(variant)).join(" - ")) ||
    `Biến thể ${variant.sku}`
  );
}

interface QuickAddToCartModalProps {
  product: Product;
  isOpen: boolean;
  onClose: () => void;
}

export function QuickAddToCartModal({
  product,
  isOpen,
  onClose,
}: QuickAddToCartModalProps) {
  const {
    productDetail,
    isLoadingDetail,
    selectedVariant,
    setSelectedVariant,
    quantity,
    setQuantity,
    handleConfirmAddToCart,
    errorMsg,
    setErrorMsg
  } = useQuickAddToCart(product, isOpen, onClose);

  if (!isOpen) return null;

  const productUnit = productDetail?.unit || product.unit || "sản phẩm";
  const currentStock = selectedVariant
    ? selectedVariant.stockQuantity
    : product.totalStock;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-sm"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <h3 className="font-bold text-lg text-slate-900 dark:text-white">
            Thêm vào giỏ hàng
          </h3>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors text-slate-500 hover:text-rose-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 flex flex-col gap-4 flex-1 min-h-0 overflow-hidden">
          <div className="flex gap-4 items-center shrink-0">
            <div className="w-24 h-24 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 relative flex-shrink-0">
              <Image
                src={selectedVariant?.images?.[0] || product.mainImage || ""}
                alt={product.name}
                fill
                sizes="96px"
                className="object-cover"
              />
            </div>
            <div className="flex-1 min-w-0">
              <h4 className="font-bold text-base text-slate-900 dark:text-white line-clamp-2 mb-1">
                {product.name}
              </h4>
              <div className="text-orange-600 dark:text-orange-400 font-extrabold text-lg">
                {new Intl.NumberFormat("vi-VN", {
                  style: "currency",
                  currency: "VND",
                }).format(
                  selectedVariant ? selectedVariant.price : product.price
                )}
              </div>
              {selectedVariant && (
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 break-all">
                  Kho: {selectedVariant.stockQuantity} {productUnit} | Mã:{" "}
                  {selectedVariant.sku}
                </div>
              )}
              {!selectedVariant && product.variantCount === 0 && (
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Kho: {product.totalStock} {productUnit}
                </div>
              )}
            </div>
          </div>

          {isLoadingDetail ? (
            <div className="flex flex-col items-center justify-center py-8 text-slate-400 shrink-0">
              <Loader2 className="w-6 h-6 animate-spin mb-2 text-orange-500" />
              <span className="text-xs">Đang tải thông tin...</span>
            </div>
          ) : (
            productDetail &&
            productDetail.variants &&
            productDetail.variants.length > 0 && (
              <div className="flex flex-col flex-1 min-h-0 gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between shrink-0">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Chọn phân loại ({productDetail.variants.length}):
                  </label>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[54vh] overflow-y-auto custom-thin-scrollbar pr-1.5 pb-1">
                  {productDetail.variants.map((variant) => {
                    const isSelected = selectedVariant?.id === variant.id;
                    const isDiscontinued = variant.status === "DISCONTINUED";
                    const isOutOfStock = variant.stockQuantity <= 0;

                    return (
                      <button
                        key={variant.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedVariant(variant);
                          if (
                            variant.stockQuantity > 0 &&
                            quantity > variant.stockQuantity
                          ) {
                            setQuantity(variant.stockQuantity);
                          }
                          if (errorMsg) setErrorMsg(null);
                        }}
                        className={`flex flex-col items-start text-left px-3.5 py-2.5 border rounded-xl transition-all ${
                          isSelected
                            ? "bg-orange-50 dark:bg-orange-900/20 border-orange-500 text-orange-700 dark:text-orange-400 shadow-sm"
                            : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-orange-300 text-slate-700 dark:text-slate-300"
                        } ${isDiscontinued || isOutOfStock ? "opacity-65" : ""}`}
                      >
                        <span className="text-xs sm:text-sm font-semibold leading-snug line-clamp-1 w-full">
                          {getVariantLabel(variant)}
                        </span>
                        <span
                          className={`text-[11px] mt-1 font-medium ${
                            isDiscontinued || isOutOfStock
                              ? "text-rose-500 dark:text-rose-400"
                              : isSelected
                              ? "text-orange-600/90 dark:text-orange-300"
                              : "text-slate-500 dark:text-slate-400"
                          }`}
                        >
                          {isDiscontinued
                            ? "Ngừng kinh doanh"
                            : `Số lượng: ${variant.stockQuantity} ${productUnit}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )
          )}
        </div>

        {/* Validation Error Message */}
        {errorMsg && (
          <div className="px-5 pb-2 text-xs font-semibold text-rose-500 text-center animate-in slide-in-from-top-1 shrink-0">
            * {errorMsg}
          </div>
        )}

        {/* Modal Footer: Số lượng nằm ngang hàng với 2 nút hành động */}
        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          {!isLoadingDetail && (
            <div className="flex items-center gap-2.5 flex-wrap">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Số lượng:
              </label>
              <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setQuantity((q) => Math.max(1, q - 1));
                  }}
                  className="p-2 text-slate-500 hover:text-orange-500 transition-colors"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-9 text-center font-bold text-sm">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (quantity < currentStock) setQuantity((q) => q + 1);
                    else
                      toast.warning(
                        `Chỉ còn ${currentStock} ${productUnit} trong kho`
                      );
                  }}
                  className="p-2 text-slate-500 hover:text-orange-500 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Còn: {currentStock} {productUnit}
              </span>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 sm:ml-auto">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              className="px-4 py-2 text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleConfirmAddToCart}
              disabled={
                isLoadingDetail || (product.variantCount > 0 && !selectedVariant)
              }
              className="px-5 py-2 text-sm font-bold text-white bg-gradient-to-r from-orange-500 to-amber-600 hover:from-orange-600 hover:to-amber-700 rounded-xl shadow-md disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              Xác nhận thêm
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
