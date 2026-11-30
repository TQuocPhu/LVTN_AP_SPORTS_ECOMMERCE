'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';

/**
 * Custom Hook bảo vệ các trang dành riêng cho khách hàng đã đăng nhập
 * (Wishlist, Profile, Đơn hàng, Thông báo, Thanh toán...).
 * Nếu chưa đăng nhập hoặc vừa đăng xuất, tự động chuyển hướng về /login kèm callbackUrl.
 */
export function useRequireCustomerAuth() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!loading && !user) {
      const target = pathname && pathname !== '/login'
        ? `/login?callbackUrl=${encodeURIComponent(pathname)}`
        : '/login';
      router.replace(target);
    }
  }, [loading, user, router, pathname]);

  return {
    user,
    authLoading: loading,
    isAuthenticated: Boolean(user),
  };
}
