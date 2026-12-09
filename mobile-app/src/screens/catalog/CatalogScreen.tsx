import React from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MainTabParamList, RootStackParamList } from '../../navigation/types';
import { Spacing, Typography } from '../../config/theme';
import { useCatalog } from '../../hooks/useCatalog';
import { useTheme } from '../../context/ThemeContext';
import { CatalogSearchBar } from '../../components/catalog/CatalogSearchBar';
import { RecentSearchDropdown } from '../../components/catalog/RecentSearchDropdown';
import { CatalogCategoryPills } from '../../components/catalog/CatalogCategoryPills';
import { HomeHeader } from '../../components/home/HomeHeader';
import { ProductCard } from '../../components/product/ProductCard';
import { CompareFloatingBar } from '../../components/product/CompareFloatingBar';
import { ProductCompareModal } from '../../components/product/ProductCompareModal';

export const CatalogScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<MainTabParamList, 'CatalogTab'>>();
  const { colors } = useTheme();

  const {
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
  } = useCatalog(route.params?.categorySlug, route.params?.keyword);

  return (
    <View style={[styles.container, { paddingTop: insets.top, backgroundColor: colors.background }]}>
      <HomeHeader />

      {/* Search Bar & Google-style Recent Searches Dropdown */}
      <View style={[styles.header, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <CatalogSearchBar
          keyword={keyword}
          onChangeText={handleSearchChange}
          onClear={handleClearSearch}
          onFocus={handleSearchFocus}
          onSubmitEditing={handleSubmitSearch}
        />
        <RecentSearchDropdown
          visible={isSearchFocused}
          items={filteredRecentSearches}
          onSelectKeyword={handleSelectRecentKeyword}
          onRemoveKeyword={handleRemoveRecentKeyword}
          onClearAll={handleClearAllRecent}
          onClose={handleCloseSearchHistory}
        />
      </View>

      {/* Category Horizontal Pills */}
      <CatalogCategoryPills
        categories={categories}
        selectedCategory={selectedCategory}
        onSelectCategory={handleSelectCategory}
      />

      {/* Product Grid */}
      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.loadingText, { color: colors.textMuted }]}>
            Đang tải danh mục thiết bị thể thao...
          </Text>
        </View>
      ) : products.length === 0 ? (
        <View style={styles.centerBox}>
          <Ionicons name="search-outline" size={48} color={colors.textMuted} />
          <Text style={[styles.emptyText, { color: colors.text }]}>Không tìm thấy sản phẩm phù hợp</Text>
          <Text style={[styles.emptySubText, { color: colors.textMuted }]}>
            Thử tìm kiếm với từ khóa khác hoặc chuyển danh mục
          </Text>
        </View>
      ) : (
        <FlatList
          data={products}
          keyExtractor={(item) => String(item.id)}
          numColumns={2}
          columnWrapperStyle={styles.columnWrapper}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          onScrollBeginDrag={handleCloseSearchHistory}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          renderItem={({ item }) => (
            <ProductCard
              product={item}
              isInCompare={compareStore.isInCompare(item.id)}
              onToggleCompare={() => compareStore.handleToggleCompare(item)}
              onPress={() =>
                navigation.navigate('ProductDetail', {
                  slug: item.slug,
                  initialProduct: item,
                })
              }
            />
          )}
        />
      )}

      <CompareFloatingBar
        itemCount={compareStore.compareItems.length}
        namesPreview={compareStore.compareNamesPreview}
        maxItems={compareStore.maxCompareItems}
        onOpenModal={compareStore.openCompareModal}
        onClearAll={compareStore.handleClearCompareAll}
      />

      <ProductCompareModal
        visible={compareStore.isModalVisible}
        items={compareStore.compareDisplayItems}
        loadingDetails={compareStore.loadingDetails}
        specRows={compareStore.specRows}
        onRemoveItem={compareStore.handleRemoveCompareItem}
        onClearAll={compareStore.handleClearCompareAll}
        onSelectProduct={(selected) => {
          compareStore.closeCompareModal();
          navigation.navigate('ProductDetail', {
            slug: selected.slug,
            initialProduct: selected,
          });
        }}
        onClose={compareStore.closeCompareModal}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  loadingText: {
    marginTop: Spacing.sm,
    fontSize: Typography.sizes.xs,
  },
  emptyText: {
    marginTop: Spacing.md,
    fontSize: Typography.sizes.md,
    fontWeight: Typography.weights.bold,
  },
  emptySubText: {
    marginTop: Spacing.xs,
    fontSize: Typography.sizes.xs,
    textAlign: 'center',
  },
  listContent: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxxl,
  },
  columnWrapper: {
    gap: Spacing.md,
  },
});
