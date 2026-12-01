import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { API_CONFIG } from '../config/api.config';
import { User } from '../types';

/**
 * Kiểm tra lỗi HTTP có phải là từ chối xác thực thực sự từ Backend (401/403, hoặc 400 khi refresh)
 * hay chỉ là lỗi mạng / timeout / server tạm ngừng (không được phép xóa token lưu trữ).
 */
export const isAuthRejectionError = (
  error: unknown,
  includeBadRequest = false
): boolean => {
  const status = (error as { response?: { status?: number } })?.response?.status;
  if (typeof status !== 'number') {
    return false;
  }
  if (status === 401 || status === 403) {
    return true;
  }
  return includeBadRequest && status === 400;
};

/**
 * Kiểm tra thiết bị hiện có còn lưu ít nhất Access Token hoặc Refresh Token không.
 */
export const hasStoredAuthTokens = async (): Promise<boolean> => {
  const [accessToken, refreshToken] = await Promise.all([
    SecureStore.getItemAsync(API_CONFIG.STORAGE_KEYS.ACCESS_TOKEN),
    SecureStore.getItemAsync(API_CONFIG.STORAGE_KEYS.REFRESH_TOKEN),
  ]);
  return Boolean(accessToken || refreshToken);
};

/**
 * Lưu cặp Access Token & Refresh Token vào SecureStore.
 */
export const saveAuthTokens = async (tokens?: {
  accessToken?: string;
  refreshToken?: string;
}): Promise<void> => {
  if (!tokens?.accessToken) {
    return;
  }
  await SecureStore.setItemAsync(API_CONFIG.STORAGE_KEYS.ACCESS_TOKEN, tokens.accessToken);
  if (tokens.refreshToken) {
    await SecureStore.setItemAsync(API_CONFIG.STORAGE_KEYS.REFRESH_TOKEN, tokens.refreshToken);
  }
};

/**
 * Xóa toàn bộ phiên đăng nhập (token trong SecureStore + thông tin user cache).
 */
export const clearAuthSessionStorage = async (): Promise<void> => {
  await Promise.allSettled([
    SecureStore.deleteItemAsync(API_CONFIG.STORAGE_KEYS.ACCESS_TOKEN),
    SecureStore.deleteItemAsync(API_CONFIG.STORAGE_KEYS.REFRESH_TOKEN),
    SecureStore.deleteItemAsync(API_CONFIG.STORAGE_KEYS.USER_DATA),
    AsyncStorage.removeItem(API_CONFIG.STORAGE_KEYS.USER_DATA),
  ]);
};

/**
 * Lưu bản sao thông tin người dùng hiện tại vào AsyncStorage để giữ trạng thái khi khởi động app lúc mất mạng.
 */
export const saveCachedUser = async (user: User): Promise<void> => {
  try {
    await AsyncStorage.setItem(API_CONFIG.STORAGE_KEYS.USER_DATA, JSON.stringify(user));
  } catch {
    // Bỏ qua nếu không ghi được cache người dùng
  }
};

/**
 * Đọc bản sao thông tin người dùng gần nhất từ AsyncStorage.
 */
export const getCachedUser = async (): Promise<User | null> => {
  try {
    const raw = await AsyncStorage.getItem(API_CONFIG.STORAGE_KEYS.USER_DATA);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
};

/**
 * Lưu email đăng nhập gần nhất để tự điền lại khi người dùng cần đăng nhập lại.
 */
export const saveLastLoginEmail = async (email?: string): Promise<void> => {
  const normalized = email?.trim();
  if (!normalized) {
    return;
  }
  try {
    await AsyncStorage.setItem(API_CONFIG.STORAGE_KEYS.LAST_EMAIL, normalized);
  } catch {
    // Bỏ qua nếu không lưu được email gần nhất
  }
};

/**
 * Lấy email đăng nhập gần nhất đã lưu trên thiết bị.
 */
export const getLastLoginEmail = async (): Promise<string> => {
  try {
    return (await AsyncStorage.getItem(API_CONFIG.STORAGE_KEYS.LAST_EMAIL)) || '';
  } catch {
    return '';
  }
};
