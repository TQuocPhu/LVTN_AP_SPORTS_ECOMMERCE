'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { usePathname } from 'next/navigation';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { useNotificationContext } from '@/context/NotificationContext';
import { warehouseInventoryController } from '@/controllers/warehouse-inventory-controller';
import { supportChatController } from '@/controllers/support-chat-controller';
import { adminSupportReportController } from '@/controllers/admin-support-report-controller';
import { importRequestController } from '@/controllers/import-request-controller';
import {
  LayoutDashboard,
  Package,
  FolderTree,
  ShoppingCart,
  Warehouse,
  Users,
  BarChart3,
  Building2,
  Mail,
  Tag,
  TicketPercent,
  MessageSquare,
  Headphones,
  ShoppingBag,
  Boxes,
  ClipboardList,
  Truck,
  ShieldAlert,
} from 'lucide-react';

export interface MenuItem {
  title: string;
  href: string;
  icon: React.ElementType;
  permission?: string;
  allowedRoles?: string[];
  badge?: 'lowStock' | 'supportQueue' | 'importRequests' | 'supportReports';
}

export interface MenuGroup {
  id: string;
  title: string;
  icon: React.ElementType;
  items: MenuItem[];
}

export function useAdminSidebar() {
  const pathname = usePathname();
  const { user } = useAdminAuth();
  const [lowStockCount, setLowStockCount] = useState<number>(0);
  const [waitingSupportCount, setWaitingSupportCount] = useState<number>(0);
  const [pendingSupportReportCount, setPendingSupportReportCount] = useState<number>(0);
  const [pendingImportCount, setPendingImportCount] = useState<number>(0);
  const [openGroupIds, setOpenGroupIds] = useState<string[]>([]);

  const { notifications } = useNotificationContext();

  const canAccessSupport = Boolean(
    user?.roleName === 'ADMIN' ||
    user?.permissions?.includes('SUPPORT_LIVE_CHAT')
  );

  const canAccessWarehouse = Boolean(
    user?.roleName === 'ADMIN' ||
    user?.roleName === 'WAREHOUSE_MANAGER'
  );

  const loadLowStockAlerts = async (isMounted = true) => {
    if (!canAccessWarehouse) return;
    try {
      const res = await warehouseInventoryController.getLowStockVariants(5, 0, 50);
      if (isMounted && res.data) {
        setLowStockCount(res.data.totalElements || res.data.content?.length || 0);
      }
    } catch {
      // Silent catch
    }
  };

  const loadPendingImportCount = useCallback(async (isMounted = true) => {
    if (!canAccessWarehouse) return;
    try {
      const count = await importRequestController.getPendingCount();
      if (isMounted) {
        setPendingImportCount(count);
      }
    } catch {
      // Silent catch
    }
  }, [canAccessWarehouse]);

  const loadWaitingSupportCount = useCallback(async (isMounted = true) => {
    if (!canAccessSupport) return;
    try {
      const res = await supportChatController.getWaitingQueue();
      if (isMounted && res.data) {
        setWaitingSupportCount(res.data.length);
      }
    } catch {
      // Silent catch
    }
  }, [canAccessSupport]);

  const loadPendingSupportReportCount = useCallback(async (isMounted = true) => {
    if (!canAccessSupport || !user) return;
    try {
      const res =
        user.roleName === 'ADMIN'
          ? await adminSupportReportController.getReportSummary()
          : await supportChatController.getMySubmittedReportSummary();
      if (isMounted && res.data) {
        setPendingSupportReportCount(res.data.pending || 0);
      }
    } catch {
      // Silent catch
    }
  }, [canAccessSupport, user]);

  useEffect(() => {
    if (!user) return;
    let isMounted = true;
    loadLowStockAlerts(isMounted);
    loadWaitingSupportCount(isMounted);
    loadPendingSupportReportCount(isMounted);
    loadPendingImportCount(isMounted);

    // Lắng nghe các sự kiện cập nhật realtime từ WebSocket
    const handleSupportUpdated = () => {
      loadWaitingSupportCount(true);
      loadPendingSupportReportCount(true);
    };

    const handleSupportReportsUpdated = () => {
      loadPendingSupportReportCount(true);
    };

    const handleInventoryUpdated = () => {
      loadLowStockAlerts(true);
    };

    const handleImportRequestsUpdated = () => {
      loadPendingImportCount(true);
    };

    window.addEventListener('support_queue_updated', handleSupportUpdated);
    window.addEventListener('support_reports_updated', handleSupportReportsUpdated);
    window.addEventListener('inventory_updated', handleInventoryUpdated);
    window.addEventListener('import_requests_updated', handleImportRequestsUpdated);

    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel('apsports_inventory');
      bc.onmessage = (event) => {
        if (event.data?.type === 'INVENTORY_UPDATED') {
          loadLowStockAlerts(true);
        } else if (event.data?.type === 'IMPORT_REQUESTS_UPDATED') {
          loadPendingImportCount(true);
        }
      };
    } catch {}

    return () => {
      isMounted = false;
      window.removeEventListener('support_queue_updated', handleSupportUpdated);
      window.removeEventListener('support_reports_updated', handleSupportReportsUpdated);
      window.removeEventListener('inventory_updated', handleInventoryUpdated);
      window.removeEventListener('import_requests_updated', handleImportRequestsUpdated);
      if (bc) {
        try {
          bc.close();
        } catch {}
      }
    };
  }, [user, loadLowStockAlerts, loadWaitingSupportCount, loadPendingSupportReportCount, loadPendingImportCount]);

  useEffect(() => {
    if (notifications && notifications.length > 0) {
      const latest = notifications[0];
      if (
        latest.actionType === 'LOW_INVENTORY' ||
        latest.actionType === 'OUT_OF_STOCK' ||
        latest.actionType === 'ORDER_PLACED' ||
        latest.actionType === 'ORDER_CANCELLED_BY_CUSTOMER' ||
        latest.actionType === 'ORDER_STATUS_CHANGED' ||
        latest.actionType === 'IMPORT_REQUEST_APPROVED'
      ) {
        loadLowStockAlerts();
      }

      if (
        latest.actionType === 'IMPORT_REQUEST_CREATED' ||
        latest.actionType === 'IMPORT_REQUEST_APPROVED' ||
        latest.actionType === 'IMPORT_REQUEST_REJECTED'
      ) {
        loadPendingImportCount();
      }

      if (latest.actionType === 'NEW_SUPPORT_REQUEST') {
        loadWaitingSupportCount();
      }
      if (latest.actionType === 'SYSTEM_ALERT') {
        loadPendingSupportReportCount();
      }
    }
  }, [notifications, loadLowStockAlerts, loadPendingImportCount, loadWaitingSupportCount]);

  // Mục đơn lập (Standalone)
  const dashboardItem: MenuItem = useMemo(
    () => ({
      title: 'Tổng Quan',
      href: '/admin/dashboard',
      icon: LayoutDashboard,
    }),
    []
  );

  // Định nghĩa các cụm chức năng (Groups) chuẩn Enterprise
  const rawGroups: MenuGroup[] = useMemo(
    () => [
      {
        id: 'commerce',
        title: 'Bán Hàng & Sản Phẩm',
        icon: ShoppingBag,
        items: [
          {
            title: 'Quản Lý Đơn Hàng',
            href: '/admin/orders',
            icon: ShoppingCart,
            permission: 'MANAGE_ORDERS',
            allowedRoles: ['ADMIN', 'STAFF'],
          },
          {
            title: 'Báo Cáo Doanh Thu',
            href: '/admin/orders/reports',
            icon: BarChart3,
            permission: 'MANAGE_ORDERS',
            allowedRoles: ['ADMIN', 'STAFF'],
          },
          {
            title: 'Quản Lý Sản Phẩm',
            href: '/admin/products',
            icon: Package,
            permission: 'MANAGE_PRODUCTS',
            allowedRoles: ['ADMIN', 'STAFF', 'WAREHOUSE_MANAGER'],
          },
          {
            title: 'Thống Kê Sản Phẩm',
            href: '/admin/products/reports',
            icon: BarChart3,
            permission: 'MANAGE_PRODUCTS',
            allowedRoles: ['ADMIN', 'STAFF'],
          },
          {
            title: 'Quản Lý Danh Mục',
            href: '/admin/categories',
            icon: FolderTree,
            permission: 'MANAGE_CATEGORIES',
            allowedRoles: ['ADMIN'],
          },
          {
            title: 'Quản Lý Mã Giảm Giá',
            href: '/admin/vouchers',
            icon: Tag,
            permission: 'MANAGE_VOUCHERS',
            allowedRoles: ['ADMIN'],
          },
          {
            title: 'Thống Kê Khuyến Mãi',
            href: '/admin/vouchers/reports',
            icon: TicketPercent,
            permission: 'MANAGE_VOUCHERS',
            allowedRoles: ['ADMIN'],
          },
        ],
      },
      {
        id: 'logistics',
        title: 'Kho Vận',
        icon: Boxes,
        items: [
          {
            title: 'Quản Lý Kho',
            href: '/admin/inventory',
            icon: Warehouse,
            permission: 'MANAGE_INVENTORY',
            allowedRoles: ['ADMIN', 'WAREHOUSE_MANAGER'],
            badge: 'lowStock',
          },
          {
            title: 'Yêu Cầu Nhập Kho',
            href: '/admin/inventory/requests',
            icon: ClipboardList,
            permission: 'MANAGE_INVENTORY',
            allowedRoles: ['ADMIN', 'WAREHOUSE_MANAGER'],
            badge: 'importRequests',
          },
          {
            title: 'Nhà Cung Cấp',
            href: '/admin/suppliers',
            icon: Building2,
            permission: 'MANAGE_INVENTORY',
            allowedRoles: ['ADMIN', 'WAREHOUSE_MANAGER'],
          },
          {
            title: 'Báo Cáo Kho Hàng',
            href: '/admin/inventory/reports',
            icon: BarChart3,
            permission: 'MANAGE_INVENTORY',
            allowedRoles: ['ADMIN', 'WAREHOUSE_MANAGER'],
          },
        ],
      },
      {
        id: 'support',
        title: 'Chăm Sóc Khách Hàng',
        icon: Headphones,
        items: [
          {
            title: 'Tư Vấn Trực Tiếp',
            href: '/admin/support-chat',
            icon: Headphones,
            permission: 'SUPPORT_LIVE_CHAT',
            allowedRoles: ['ADMIN', 'STAFF'],
            badge: 'supportQueue',
          },
          {
            title: 'Báo Cáo Vi Phạm',
            href: '/admin/support-reports',
            icon: ShieldAlert,
            permission: 'SUPPORT_LIVE_CHAT',
            allowedRoles: ['ADMIN', 'STAFF'],
            badge: 'supportReports',
          },
          {
            title: 'Quản Lý Đánh Giá',
            href: '/admin/reviews',
            icon: MessageSquare,
            permission: 'MANAGE_PRODUCTS',
            allowedRoles: ['ADMIN', 'STAFF'],
          },
          {
            title: 'Đánh Giá Giao Hàng',
            href: '/admin/delivery-reviews',
            icon: Truck,
            permission: 'MANAGE_ORDERS',
            allowedRoles: ['ADMIN', 'STAFF'],
          },
          {
            title: 'Quản Lý Liên Hệ',
            href: '/admin/contacts',
            icon: Mail,
            permission: 'MANAGE_CONTACTS',
            allowedRoles: ['ADMIN', 'STAFF'],
          },
        ],
      },
      {
        id: 'system',
        title: 'Quản Trị Hệ Thống',
        icon: Users,
        items: [
          {
            title: 'Quản Lý Người Dùng',
            href: '/admin/users',
            icon: Users,
            permission: 'MANAGE_USERS',
            allowedRoles: ['ADMIN'],
          },
        ],
      },
    ],
    []
  );

  // Kiểm tra phân quyền truy cập menu
  const hasAccessToMenuItem = useCallback(
    (item: MenuItem): boolean => {
      if (!user) return false;
      if (user.roleName === 'ADMIN') return true;
      if (!item.permission && !item.allowedRoles) return true;

      if (item.allowedRoles && item.allowedRoles.length > 0) {
        return item.allowedRoles.includes(user.roleName);
      }

      if (item.permission && user.permissions && user.permissions.includes(item.permission)) {
        return true;
      }

      return false;
    },
    [user]
  );

  // Lọc các cụm và các menu con theo quyền
  const visibleGroups = useMemo<MenuGroup[]>(() => {
    return rawGroups
      .map((group) => ({
        ...group,
        items: group.items.filter(hasAccessToMenuItem),
      }))
      .filter((group) => group.items.length > 0);
  }, [rawGroups, hasAccessToMenuItem]);

  // Kiểm tra route active (Hỗ trợ phân biệt chính xác giữa các menu con cùng tiền tố như /admin/inventory và /admin/inventory/requests)
  const isItemActive = useCallback(
    (href: string): boolean => {
      if (pathname === href) {
        return true;
      }
      if (href === '/admin/dashboard') {
        return false;
      }
      if (pathname.startsWith(href + '/')) {
        // Kiểm tra xem có menu item nào khác trong sidebar có tiền tố khớp cụ thể và dài hơn không
        const allItems = visibleGroups.flatMap((g) => g.items);
        const hasMoreSpecificItem = allItems.some(
          (other) =>
            other.href !== href &&
            other.href.startsWith(href + '/') &&
            (pathname === other.href || pathname.startsWith(other.href + '/'))
        );
        return !hasMoreSpecificItem;
      }
      return false;
    },
    [pathname, visibleGroups]
  );

  const isGroupActive = useCallback(
    (group: MenuGroup): boolean => {
      return group.items.some((item) => isItemActive(item.href));
    },
    [isItemActive]
  );

  // Tự động mở cụm chứa menu active khi pathname thay đổi
  useEffect(() => {
    const activeGroup = visibleGroups.find((g) => isGroupActive(g));
    if (activeGroup) {
      setOpenGroupIds((prev) => (prev.includes(activeGroup.id) ? prev : [...prev, activeGroup.id]));
    }
  }, [pathname, visibleGroups, isGroupActive]);

  const toggleGroup = useCallback((groupId: string) => {
    setOpenGroupIds((prev) =>
      prev.includes(groupId) ? prev.filter((id) => id !== groupId) : [...prev, groupId]
    );
  }, []);

  const isGroupOpen = useCallback(
    (groupId: string): boolean => {
      return openGroupIds.includes(groupId);
    },
    [openGroupIds]
  );

  // Danh sách phẳng cho tính tương thích ngược
  const visibleMenuItems = useMemo<MenuItem[]>(() => {
    const flat: MenuItem[] = [dashboardItem];
    visibleGroups.forEach((g) => flat.push(...g.items));
    return flat;
  }, [dashboardItem, visibleGroups]);

  return {
    pathname,
    user,
    dashboardItem,
    visibleGroups,
    openGroupIds,
    toggleGroup,
    isGroupOpen,
    isGroupActive,
    isItemActive,
    visibleMenuItems,
    lowStockCount,
    waitingSupportCount,
    pendingSupportReportCount,
    pendingImportCount,
  };
}
