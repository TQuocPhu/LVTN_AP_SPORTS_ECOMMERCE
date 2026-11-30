import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { useWishlist as useWishlistFromContext } from '@/context/WishlistContext';

interface UseWishlistOptions {
  requireAuth?: boolean;
}

/**
 * Custom Hook cho Danh sách yêu thích.
 * Chỉ kích hoạt điều hướng bắt buộc đăng nhập khi truyền `requireAuth: true` (tại trang /wishlist),
 * tránh ảnh hưởng tới Navbar dùng chung trên toàn hệ thống (/admin, /demo, trang chủ...).
 */
export function useWishlist(options: UseWishlistOptions = {}) {
  const { requireAuth = false } = options;
  const wishlist = useWishlistFromContext();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (requireAuth && !authLoading && !user) {
      const target = pathname && pathname !== '/login'
        ? `/login?callbackUrl=${encodeURIComponent(pathname)}`
        : '/login';
      router.replace(target);
    }
  }, [requireAuth, authLoading, user, router, pathname]);

  return {
    ...wishlist,
    isCheckingAuth: requireAuth ? authLoading || !user : false,
  };
}
