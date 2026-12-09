import { useState, useEffect, useCallback, useMemo } from 'react';
import { productController } from '../controllers/product-controller';
import { Category, Product } from '../types';
import {
  getRecentSearches,
  saveRecentSearch,
  removeRecentSearch,
  clearRecentSearches,
} from '../utils/recentSearches';
import { useProductCompare } from './useProductCompare';

// Tìm ID danh mục theo slug trong cây phân cấp (Cấp 1 -> Cấp 2 -> Cấp 3)
const findCategoryIdBySlug = (list: Category[], slug: string): number | undefined => {
  for (const cat of list) {
    if (cat.slug === slug) return cat.id;
    if (cat.children && cat.children.length > 0) {
      const found = findCategoryIdBySlug(cat.children, slug);
      if (found !== undefined) return found;
    }
  }
  return undefined;
};

export const useCatalog = (initialCategorySlug?: string, initialKeyword?: string) => {
  const compareStore = useProductCompare();
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategorySlug || 'all');
  const [keyword, setKeyword] = useState<string>(initialKeyword || '');
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [isSearchFocused, setIsSearchFocused] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  // Nạp lịch sử từ khóa tìm kiếm gần đây từ AsyncStorage
  useEffect(() => {
    getRecentSearches().then(setRecentSearches);
  }, []);

  // Đồng bộ lại bộ lọc khi điều hướng từ Trang chủ (HomeCategoryRow) sang Tab Sản phẩm
  useEffect(() => {
    if (initialCategorySlug !== undefined) {
      setSelectedCategory(initialCategorySlug || 'all');
    }
  }, [initialCategorySlug]);

  useEffect(() => {
    if (initialKeyword !== undefined) {
      setKeyword(initialKeyword || '');
    }
  }, [initialKeyword]);

  // Nạp danh mục
  useEffect(() => {
    productController
      .getCategories()
      .then((res) => setCategories(res.data || []))
      .catch((err) => console.error('Lỗi khi tải danh mục:', err));
  }, []);

  // Nạp sản phẩm theo bộ lọc (truyền categoryId để Backend tự động gộp cả danh mục con Cấp 2/3)
  const fetchProducts = useCallback(async () => {
    setLoading(true);
    try {
      const resolvedCatId =
        selectedCategory === 'all' ? undefined : findCategoryIdBySlug(categories, selectedCategory);
      const res = await productController.getProducts({
        categoryId: resolvedCatId,
        categorySlug:
          selectedCategory === 'all' || resolvedCatId !== undefined ? undefined : selectedCategory,
        keyword: keyword.trim() || undefined,
        size: 30,
      });
      const items = res.data?.content || res.data || [];
      setProducts(items);
    } catch (err) {
      console.error('Lỗi khi tải sản phẩm catalog:', err);
      setProducts([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedCategory, keyword, categories]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchProducts();
  }, [fetchProducts]);

  const handleSelectCategory = useCallback((slug: string) => {
    setSelectedCategory(slug);
  }, []);

  const handleSearchChange = useCallback((text: string) => {
    setKeyword(text);
    setIsSearchFocused(true);
  }, []);

  const handleClearSearch = useCallback(() => {
    setKeyword('');
    setIsSearchFocused(true);
  }, []);

  const handleSearchFocus = useCallback(() => {
    getRecentSearches().then(setRecentSearches);
    setIsSearchFocused(true);
  }, []);

  const handleCloseSearchHistory = useCallback(() => {
    setIsSearchFocused(false);
  }, []);

  const handleSubmitSearch = useCallback(async () => {
    const trimmed = keyword.trim();
    if (trimmed.length >= 2) {
      const updated = await saveRecentSearch(trimmed);
      setRecentSearches(updated);
    }
    setIsSearchFocused(false);
  }, [keyword]);

  const handleSelectRecentKeyword = useCallback(async (term: string) => {
    setKeyword(term);
    setIsSearchFocused(false);
    const updated = await saveRecentSearch(term);
    setRecentSearches(updated);
  }, []);

  const handleRemoveRecentKeyword = useCallback(async (term: string) => {
    const updated = await removeRecentSearch(term);
    setRecentSearches(updated);
  }, []);

  const handleClearAllRecent = useCallback(async () => {
    const updated = await clearRecentSearches();
    setRecentSearches(updated);
    setIsSearchFocused(false);
  }, []);

  // Lọc gợi ý từ khóa gần đây khớp với nội dung đang gõ
  const filteredRecentSearches = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (!q) return recentSearches;
    return recentSearches.filter((item) => item.toLowerCase().includes(q));
  }, [keyword, recentSearches]);

  // Tự động lưu từ khóa vào lịch sử khi người dùng gõ dừng ổn định
  useEffect(() => {
    const trimmed = keyword.trim();
    if (trimmed.length < 2) return;
    const timer = setTimeout(() => {
      saveRecentSearch(trimmed).then(setRecentSearches);
    }, 1000);
    return () => clearTimeout(timer);
  }, [keyword]);

  return {
    categories,
    products,
    selectedCategory,
    keyword,
    filteredRecentSearches,
    isSearchFocused,
    loading,
    refreshing,
    onRefresh,
    handleSelectCategory,
    handleSearchChange,
    handleClearSearch,
    handleSearchFocus,
    handleCloseSearchHistory,
    handleSubmitSearch,
    handleSelectRecentKeyword,
    handleRemoveRecentKeyword,
    handleClearAllRecent,
    compareStore,
  };
};
