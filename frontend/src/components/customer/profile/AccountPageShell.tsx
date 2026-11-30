'use client';

import { useAuth } from '@/hooks/useAuth';
import { useProfile, ProfileActiveTab } from '@/hooks/useProfile';
import { useAddresses } from '@/hooks/useAddresses';
import { useAccountSessions } from '@/hooks/useAccountSessions';

import PageHeaderBanner from '@/components/ui/PageHeaderBanner';
import AccountOverviewTab from './AccountOverviewTab';
import AccountInfoTab from './AccountInfoTab';
import ChangePasswordTab from './ChangePasswordTab';
import ShippingAddressesTab from './ShippingAddressesTab';
import AccountSessionsTab from './AccountSessionsTab';

import {
  User,
  UserCheck,
  Lock,
  MapPin,
  Smartphone,
  LogOut,
  Loader2,
} from 'lucide-react';

import ConfirmLogoutModal from '@/components/ui/ConfirmLogoutModal';

/**
 * Component Khung giao diện quản lý Tài khoản cá nhân của khách hàng.
 * Tuân thủ nghiêm ngặt kiến trúc Layer Architecture:
 * - Pure UI Component: Không sử dụng useState / useEffect trong Component.
 * - Toàn bộ trạng thái (activeTab, isLogoutModalOpen, profile...) được quản lý bởi `useProfile()`.
 */
export default function AccountPageShell() {
  const { user, loading: authLoading } = useAuth();
  const {
    profile,
    loading: profileLoading,
    avatarPreview,
    activeTab,
    setActiveTab,
    isLogoutModalOpen,
    openLogoutModal,
    closeLogoutModal,
    handleLogout,
    updateProfile,
    uploadAvatar,
    changePassword,
  } = useProfile();

  const {
    addresses,
    loading: addressLoading,
    createAddress,
    updateAddress,
    deleteAddress,
    setDefaultAddress,
  } = useAddresses();

  const {
    sessions,
    loading: sessionsLoading,
    revoking: sessionsRevoking,
    confirmTarget: sessionConfirmTarget,
    otherDevicesCount,
    fetchSessions,
    openConfirmRevokeOne,
    openConfirmRevokeOthers,
    closeConfirmModal: closeSessionConfirmModal,
    handleConfirmRevoke,
    formatSessionTime,
  } = useAccountSessions(activeTab === 'sessions');

  const navItems: {
    id: string;
    key: ProfileActiveTab;
    label: string;
    icon: typeof User;
  }[] = [
    {
      id: 'tab-nav-overview',
      key: 'overview',
      label: 'Tài khoản',
      icon: User,
    },
    {
      id: 'tab-nav-info',
      key: 'info',
      label: 'Thông tin tài khoản',
      icon: UserCheck,
    },
    {
      id: 'tab-nav-password',
      key: 'password',
      label: 'Thay đổi mật khẩu',
      icon: Lock,
    },
    {
      id: 'tab-nav-addresses',
      key: 'addresses',
      label: 'Địa chỉ giao hàng',
      icon: MapPin,
    },
    {
      id: 'tab-nav-sessions',
      key: 'sessions',
      label: 'Thiết bị đăng nhập',
      icon: Smartphone,
    },
  ];

  const currentProfile = profile || (user as never);

  return (
    <div className="flex-1 flex flex-col">
      {/* ── Header Banner chuẩn – dùng component PageHeaderBanner chung với trang login ── */}
      <PageHeaderBanner
        title="TÀI KHOẢN"
        breadcrumbs={[{ label: 'Tài khoản' }]}
      />

      {/* ── Khu vực nội dung chính ── */}
      <div className="flex-1 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-300">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 w-full">
          {authLoading || profileLoading ? (
            <div className="flex justify-center items-center py-20">
              <Loader2 className="w-10 h-10 text-red-500 animate-spin" />
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
              {/* ── Sidebar Navigation ── */}
              <div className="lg:col-span-1 space-y-2">
                <nav className="p-3 rounded-2xl dark:border-slate-800 bg-white dark:bg-slate-900/80 backdrop-blur-xl shadow-xl space-y-1">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.key;
                    return (
                      <button
                        key={item.key}
                        id={item.id}
                        onClick={() => setActiveTab(item.key)}
                        className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl font-medium text-sm transition-all text-left text-slate-700 dark:text-slate-200 ${
                          isActive
                            ? 'bg-red-600 !text-white shadow-md shadow-red-600/30'
                            : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 flex-shrink-0 ${isActive ? 'text-white' : 'text-red-500'}`}
                        />
                        {item.label}
                      </button>
                    );
                  })}

                  {/* Nút Đăng xuất */}
                  <div className="border-t border-slate-200 dark:border-slate-800 mt-2 pt-2">
                    <button
                      id="tab-nav-logout"
                      onClick={openLogoutModal}
                      className="w-full flex items-center gap-3 px-4 py-3 rounded-xl font-medium text-sm text-red-500 hover:text-red-400 hover:bg-red-500/10 transition-all text-left"
                    >
                      <LogOut className="w-4 h-4 text-red-500 flex-shrink-0" />
                      Đăng xuất
                    </button>
                  </div>
                </nav>
              </div>

              {/* ── Nội dung Tab động ── */}
              <div className="lg:col-span-3">
                {activeTab === 'overview' && (
                  <AccountOverviewTab profile={currentProfile} />
                )}

                {activeTab === 'info' && (
                  <AccountInfoTab
                    profile={currentProfile}
                    avatarPreview={avatarPreview}
                    onUpdateProfile={updateProfile}
                    onUploadAvatar={uploadAvatar}
                  />
                )}

                {activeTab === 'password' && (
                  <ChangePasswordTab
                    profile={currentProfile}
                    onChangePassword={changePassword}
                  />
                )}

                {activeTab === 'addresses' && (
                  <ShippingAddressesTab
                    addresses={addresses}
                    loading={addressLoading}
                    onCreateAddress={createAddress}
                    onUpdateAddress={updateAddress}
                    onDeleteAddress={deleteAddress}
                    onSetDefaultAddress={setDefaultAddress}
                  />
                )}

                {activeTab === 'sessions' && (
                  <AccountSessionsTab
                    sessions={sessions}
                    loading={sessionsLoading}
                    revoking={sessionsRevoking}
                    confirmTarget={sessionConfirmTarget}
                    otherDevicesCount={otherDevicesCount}
                    onRefresh={fetchSessions}
                    onRequestRevokeOne={openConfirmRevokeOne}
                    onRequestRevokeOthers={openConfirmRevokeOthers}
                    onCloseConfirm={closeSessionConfirmModal}
                    onConfirmRevoke={handleConfirmRevoke}
                    formatSessionTime={formatSessionTime}
                  />
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modern Glassmorphic Logout Confirmation Modal */}
      <ConfirmLogoutModal
        isOpen={isLogoutModalOpen}
        onClose={closeLogoutModal}
        onConfirm={handleLogout}
      />
    </div>
  );
}
