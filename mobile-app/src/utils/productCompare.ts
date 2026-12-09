import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter } from 'react-native';
import { Product } from '../types';

export const COMPARE_STORAGE_KEY = '@apsports_compare_products';
export const COMPARE_EVENT = 'mobile_product_compare_updated';
export const MAX_COMPARE_ITEMS = 3;

export interface MobileCompareItem extends Product {
  detailsLoaded?: boolean;
}

function isValidMobileCompareItem(raw: unknown): raw is MobileCompareItem {
  if (!raw || typeof raw !== 'object') return false;
  const c = raw as Record<string, unknown>;
  return (
    typeof c.id === 'number' &&
    Number.isFinite(c.id) &&
    c.id > 0 &&
    typeof c.name === 'string' &&
    c.name.trim().length > 0 &&
    typeof c.slug === 'string' &&
    c.slug.trim().length > 0
  );
}

function toCompactMobileCompareItem(product: Product | MobileCompareItem): MobileCompareItem {
  const existing = product as Partial<MobileCompareItem>;
  const hasSpecs = Boolean(
    product.specifications && Object.keys(product.specifications).length > 0
  );
  const hasVariants = Boolean(product.variants && product.variants.length > 0);

  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    basePrice: product.basePrice ?? 0,
    originalPrice: product.originalPrice,
    thumbnail: product.thumbnail,
    category: product.category,
    brand: product.brand,
    variants: product.variants,
    averageRating: product.averageRating ?? 0,
    reviewsCount: product.reviewsCount ?? 0,
    totalSold: product.totalSold ?? 0,
    weight: product.weight,
    specifications: product.specifications,
    detailsLoaded: Boolean(existing.detailsLoaded || hasSpecs || hasVariants),
  };
}

export async function getMobileCompareProducts(): Promise<MobileCompareItem[]> {
  try {
    const raw = await AsyncStorage.getItem(COMPARE_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidMobileCompareItem).slice(0, MAX_COMPARE_ITEMS);
  } catch {
    return [];
  }
}

async function writeMobileCompareProducts(
  list: MobileCompareItem[]
): Promise<MobileCompareItem[]> {
  const safeList = list.slice(0, MAX_COMPARE_ITEMS);
  try {
    await AsyncStorage.setItem(COMPARE_STORAGE_KEY, JSON.stringify(safeList));
    DeviceEventEmitter.emit(COMPARE_EVENT, safeList);
  } catch {
    // Bỏ qua nếu bộ nhớ cục bộ lỗi
  }
  return safeList;
}

export async function toggleMobileCompareProduct(
  product: Product | MobileCompareItem
): Promise<{ items: MobileCompareItem[]; status: 'added' | 'removed' | 'limit_reached' }> {
  const current = await getMobileCompareProducts();
  const exists = current.some((item) => item.id === product.id);

  if (exists) {
    const next = await writeMobileCompareProducts(
      current.filter((item) => item.id !== product.id)
    );
    return { items: next, status: 'removed' };
  }

  if (current.length >= MAX_COMPARE_ITEMS) {
    return { items: current, status: 'limit_reached' };
  }

  const next = await writeMobileCompareProducts([
    ...current,
    toCompactMobileCompareItem(product),
  ]);
  return { items: next, status: 'added' };
}

export async function removeMobileCompareProduct(
  productId: number
): Promise<MobileCompareItem[]> {
  const current = await getMobileCompareProducts();
  return writeMobileCompareProducts(current.filter((item) => item.id !== productId));
}

export async function clearMobileCompareProducts(): Promise<MobileCompareItem[]> {
  try {
    await AsyncStorage.removeItem(COMPARE_STORAGE_KEY);
    DeviceEventEmitter.emit(COMPARE_EVENT, []);
  } catch {
    // Bỏ qua
  }
  return [];
}

export async function mergeMobileCompareDetails(
  details: Product[]
): Promise<MobileCompareItem[]> {
  const current = await getMobileCompareProducts();
  if (!details.length) return current;

  const map = new Map<number, Product>();
  details.forEach((d) => map.set(d.id, d));

  const updated = current.map((item) => {
    const full = map.get(item.id);
    if (!full) return item;
    return {
      ...toCompactMobileCompareItem(full),
      detailsLoaded: true,
    };
  });

  return writeMobileCompareProducts(updated);
}
