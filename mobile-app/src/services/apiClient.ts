import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import * as SecureStore from 'expo-secure-store';
import { DeviceEventEmitter, Platform } from 'react-native';
import { API_CONFIG } from '../config/api.config';
import { TokenResponse } from '../types';

const generateUUID = () => {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

let cachedDeviceId: string | null = null;

export const getOrCreateDeviceId = async (): Promise<string> => {
  if (cachedDeviceId) return cachedDeviceId;
  try {
    let deviceId = await SecureStore.getItemAsync('DEVICE_UNIQUE_ID');
    if (!deviceId) {
      deviceId = generateUUID();
      await SecureStore.setItemAsync('DEVICE_UNIQUE_ID', deviceId);
    }
    cachedDeviceId = deviceId;
    return deviceId;
  } catch {
    return 'mobile-client-default';
  }
};

export const apiClient = axios.create({
  baseURL: API_CONFIG.BASE_URL,
  timeout: API_CONFIG.TIMEOUT,
  headers: {
    'Content-Type': 'application/json',
    'X-Client-Type': API_CONFIG.CLIENT_TYPE,
    'Bypass-Tunnel-Reminder': 'true',
  },
});

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (err: any) => void;
}> = [];

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else if (token) {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

// 1. Request Interceptor: Tự động đính kèm Bearer Token & Device Identifier từ SecureStore
apiClient.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    try {
      const accessToken = await SecureStore.getItemAsync(
        API_CONFIG.STORAGE_KEYS.ACCESS_TOKEN
      );
      if (accessToken && config.headers) {
        config.headers.Authorization = `Bearer ${accessToken}`;
      }

      const deviceId = await getOrCreateDeviceId();
      if (config.headers) {
        config.headers['X-Device-Id'] = deviceId;
        config.headers['X-Device-OS'] = Platform.OS.toUpperCase();
        config.headers['X-Device-Name'] = `Mobile App (${Platform.OS === 'ios' ? 'iOS' : 'Android'})`;
      }
    } catch {
      // Bỏ qua lỗi đọc SecureStore nếu môi trường chưa sẵn sàng
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// 2. Response Interceptor: Tự động Silent Refresh Token khi gặp lỗi 401
apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & {
      _retry?: boolean;
    };

    if (error.response?.status === 401 && !originalRequest._retry) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            if (originalRequest.headers) {
              originalRequest.headers.Authorization = `Bearer ${token}`;
            }
            return apiClient(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const refreshToken = await SecureStore.getItemAsync(
          API_CONFIG.STORAGE_KEYS.REFRESH_TOKEN
        );

        if (!refreshToken) {
          await SecureStore.deleteItemAsync(API_CONFIG.STORAGE_KEYS.ACCESS_TOKEN);
          await SecureStore.deleteItemAsync(API_CONFIG.STORAGE_KEYS.USER_DATA);
          DeviceEventEmitter.emit('auth:session_revoked');
          processQueue(error, null);
          return Promise.reject(error);
        }

        const deviceId = await getOrCreateDeviceId();
        // Gọi API refresh token riêng biệt không qua interceptor
        const res = await axios.post<{ data: TokenResponse }>(
          `${API_CONFIG.BASE_URL}/customer/auth/refresh`,
          { refreshToken },
          {
            headers: {
              'Content-Type': 'application/json',
              'X-Client-Type': API_CONFIG.CLIENT_TYPE,
              'X-Device-Id': deviceId,
              'X-Device-OS': Platform.OS.toUpperCase(),
              'Bypass-Tunnel-Reminder': 'true',
            },
          }
        );

        const newTokens = res.data?.data;
        if (newTokens?.accessToken) {
          await SecureStore.setItemAsync(
            API_CONFIG.STORAGE_KEYS.ACCESS_TOKEN,
            newTokens.accessToken
          );
          if (newTokens.refreshToken) {
            await SecureStore.setItemAsync(
              API_CONFIG.STORAGE_KEYS.REFRESH_TOKEN,
              newTokens.refreshToken
            );
          }

          if (originalRequest.headers) {
            originalRequest.headers.Authorization = `Bearer ${newTokens.accessToken}`;
          }

          processQueue(null, newTokens.accessToken);
          return apiClient(originalRequest);
        }
      } catch (refreshErr) {
        processQueue(refreshErr, null);
        // Xóa token hết hạn / bị thu hồi khỏi SecureStore và thông báo AuthContext đồng bộ đăng xuất ngay
        await SecureStore.deleteItemAsync(API_CONFIG.STORAGE_KEYS.ACCESS_TOKEN);
        await SecureStore.deleteItemAsync(API_CONFIG.STORAGE_KEYS.REFRESH_TOKEN);
        await SecureStore.deleteItemAsync(API_CONFIG.STORAGE_KEYS.USER_DATA);
        DeviceEventEmitter.emit('auth:session_revoked');

        // Nếu là GET request công khai (VD: xem chi tiết sản phẩm), thử gọi lại không kèm Authorization để không làm lỗi màn hình
        if (
          originalRequest.method?.toLowerCase() === 'get' &&
          originalRequest.headers?.Authorization &&
          !originalRequest.url?.includes('/customer/auth/') &&
          !originalRequest.url?.includes('/customer/orders') &&
          !originalRequest.url?.includes('/customer/profile') &&
          !originalRequest.url?.includes('/customer/cart') &&
          !originalRequest.url?.includes('/customer/wishlist') &&
          !originalRequest.url?.includes('/customer/notifications')
        ) {
          delete originalRequest.headers.Authorization;
          return apiClient(originalRequest);
        }

        return Promise.reject(refreshErr);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);
