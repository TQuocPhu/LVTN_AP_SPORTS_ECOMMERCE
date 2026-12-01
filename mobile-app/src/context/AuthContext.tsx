import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { DeviceEventEmitter } from 'react-native';
import { CustomerLoginResponse, GoogleLoginPayload, User } from '../types';
import { authController } from '../controllers/auth-controller';
import { appAlert } from './AlertContext';
import {
  clearAuthSessionStorage,
  getCachedUser,
  hasStoredAuthTokens,
  isAuthRejectionError,
  saveAuthTokens,
  saveCachedUser,
  saveLastLoginEmail,
} from '../utils/authStorage';

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, pass: string) => Promise<void>;
  loginWithGoogle: (payload: GoogleLoginPayload) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const lastRevokeAlertRef = useRef<number>(0);

  // Lắng nghe sự kiện phiên bị thu hồi từ xa / hết hạn (401) để đồng bộ ngay trạng thái đăng xuất trên Mobile
  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener('auth:session_revoked', () => {
      setUser((prev) => {
        if (prev !== null) {
          const now = Date.now();
          if (now - lastRevokeAlertRef.current > 3000) {
            lastRevokeAlertRef.current = now;
            appAlert(
              'Phiên đăng nhập đã kết thúc',
              'Tài khoản của bạn đã bị đăng xuất khỏi thiết bị này. Vui lòng đăng nhập lại.'
            );
          }
        }
        return null;
      });
    });
    return () => subscription.remove();
  }, []);

  const applyAuthenticatedSession = useCallback(async (data: CustomerLoginResponse) => {
    await saveAuthTokens(data.tokens);
    if (data.user) {
      await Promise.all([saveCachedUser(data.user), saveLastLoginEmail(data.user.email)]);
    }
    setUser(data.user);
  }, []);

  // Khôi phục session khi mở app
  useEffect(() => {
    const initAuth = async () => {
      try {
        const hasTokens = await hasStoredAuthTokens();
        if (!hasTokens) {
          return;
        }

        const res = await authController.getMe();
        setUser(res.data);
        await Promise.all([saveCachedUser(res.data), saveLastLoginEmail(res.data.email)]);
      } catch (err) {
        if (isAuthRejectionError(err)) {
          // Chỉ xóa token khi Backend xác nhận từ chối (401/403), không xóa khi lỗi mạng/server tạm ngừng
          await clearAuthSessionStorage();
          setUser(null);
        } else {
          const cachedUser = await getCachedUser();
          if (cachedUser) {
            setUser(cachedUser);
          }
        }
      } finally {
        setIsLoading(false);
      }
    };

    initAuth();
  }, []);

  /**
   * Đăng nhập bằng Email & Mật khẩu truyền thống.
   * Lưu cặp khóa AT & RT vào SecureStore và cache thông tin tài khoản.
   */
  const login = useCallback(
    async (email: string, pass: string) => {
      setIsLoading(true);
      try {
        const res = await authController.login(email, pass);
        await applyAuthenticatedSession(res.data);
      } finally {
        setIsLoading(false);
      }
    },
    [applyAuthenticatedSession]
  );

  /**
   * Đăng nhập bằng Google OAuth2 (Authorization Code hoặc ID Token).
   * Lưu cặp khóa AT & RT xoay vòng vào SecureStore và đồng bộ thông tin User (gồm googleId, avatar).
   */
  const loginWithGoogle = useCallback(
    async (payload: GoogleLoginPayload) => {
      setIsLoading(true);
      try {
        const res = await authController.loginWithGoogle(payload);
        await applyAuthenticatedSession(res.data);
      } finally {
        setIsLoading(false);
      }
    },
    [applyAuthenticatedSession]
  );

  const logout = useCallback(async () => {
    try {
      await authController.logout();
    } finally {
      await clearAuthSessionStorage();
      setUser(null);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await authController.getMe();
      setUser(res.data);
      await saveCachedUser(res.data);
    } catch (err) {
      if (isAuthRejectionError(err)) {
        setUser(null);
      }
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: !!user,
        login,
        loginWithGoogle,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
