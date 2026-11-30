import { toast } from "sonner";
import { ApiResponse, ApiError, ApiClientOptions } from "./types";
import { getCookie, eraseCookie } from "./cookies";
import {
  getIsRefreshing,
  setIsRefreshing,
  subscribeTokenRefresh,
  onRefreshed,
} from "./refresh-state";

/**
 * Địa chỉ URL gốc của Backend REST API
 * Nạp từ biến môi trường NEXT_PUBLIC_API_URL (mặc định: http://localhost:8080/api/v1)
 */
export const BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080/api/v1";

/**
 * Hàm gọi API chung (Base API Client Wrapper) sử dụng fetch API
 *
 * @template T - Kiểu dữ liệu nhận về trong trường `data` của ApiResponse
 * @param {string} endpoint - Đường dẫn API (Ví dụ: '/auth/login', '/products')
 * @param {ApiClientOptions} options - Cấu hình tùy chọn cho fetch (method, body, headers...)
 * @param {boolean} isRetry - Tránh lặp vô tận (Infinite loop) khi retry request
 * @returns {Promise<ApiResponse<T>>} Phản hồi chuẩn hóa từ server
 */
function clearSessionAndRedirect(currentPath: string, endpoint: string) {
  eraseCookie("accessToken");
  eraseCookie("refreshToken");
  if (typeof window !== "undefined") {
    if (currentPath.startsWith("/demo")) {
      localStorage.removeItem("apsports_logistics_has_session");
    } else if (currentPath.startsWith("/admin")) {
      localStorage.removeItem("apsports_admin_has_session");
    } else {
      localStorage.removeItem("apsports_has_session");
    }
  }
  if (typeof window !== "undefined" && !endpoint.includes("/auth/me")) {
    if (currentPath.startsWith("/demo") && currentPath !== "/demo/login") {
      window.location.href = `/demo/login?reason=session_expired&callbackUrl=${encodeURIComponent(currentPath)}`;
    } else if (currentPath.startsWith("/admin") && currentPath !== "/admin/login") {
      window.location.href = `/admin/login?reason=session_expired&callbackUrl=${encodeURIComponent(currentPath)}`;
    } else if (currentPath.startsWith("/demo") || currentPath.startsWith("/admin")) {
      // Đang ở trang login của /demo hoặc /admin -> không phát sự kiện session_revoked của khách hàng
      return;
    } else {
      const isProtectedRoute = [
        "/profile",
        "/account",
        "/orders",
        "/checkout",
        "/notifications",
        "/wishlist",
      ].some((p) => currentPath.startsWith(p));
      // Phát sự kiện đồng bộ AuthContext & Navbar ngay lập tức nếu phiên bị thu hồi từ xa
      window.dispatchEvent(new CustomEvent("auth:session_revoked"));
      if (isProtectedRoute) {
        window.location.href = `/login?reason=session_expired&callbackUrl=${encodeURIComponent(currentPath)}`;
      }
    }
  }
}

export async function apiClient<T>(
  endpoint: string,
  options: ApiClientOptions = {},
  isRetry: boolean = false,
): Promise<ApiResponse<T>> {
  // 1. Tự động lấy Access Token từ COOKIE nếu có (ví dụ môi trường không HttpOnly)
  const token = getCookie("accessToken");
  let xsrfToken = getCookie("XSRF-TOKEN");
  const method = (options.method || "GET").toUpperCase();
  const requiresCsrf = ["POST", "PUT", "DELETE", "PATCH"].includes(method);

  // Nếu là mutation cần CSRF mà chưa có XSRF-TOKEN trong cookie, tự động fetch endpoint /csrf để nhận cookie
  if (requiresCsrf && !xsrfToken && typeof window !== "undefined" && !endpoint.includes("/csrf")) {
    try {
      await fetch(`${BASE_URL}/csrf`, { credentials: "include" });
      xsrfToken = getCookie("XSRF-TOKEN");
    } catch {
      // bỏ qua nếu lỗi mạng, tiếp tục gửi request
    }
  }

  // 2. Thiết lập HTTP Headers mặc định (JSON format + Bearer JWT Token từ Cookie + Client Type header + CSRF Token)
  const isFormData = options.body instanceof FormData;
  const headers: HeadersInit = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(requiresCsrf && xsrfToken ? { "X-XSRF-TOKEN": xsrfToken } : {}),
    "X-Client-Type": "web",
    ...options.headers,
  };

  // 3. Tự động ngắt request (Abort) sau timeout (Mặc định: 30s, hoặc truyền qua options)
  let isTimeout = false;
  const timeoutMs = options.timeoutMs ?? 30000;
  const timeoutController = new AbortController();
  const timeoutId = setTimeout(() => {
    isTimeout = true;
    timeoutController.abort();
  }, timeoutMs);

  // Kết hợp signal từ caller (options.signal) và timeoutController
  let effectiveSignal: AbortSignal;
  if (options.signal) {
    if (typeof AbortSignal.any === "function") {
      effectiveSignal = AbortSignal.any([options.signal, timeoutController.signal]);
    } else {
      const merged = new AbortController();
      const forwardAbort = () => merged.abort();
      options.signal.addEventListener("abort", forwardAbort);
      timeoutController.signal.addEventListener("abort", forwardAbort);
      effectiveSignal = merged.signal;
    }
  } else {
    effectiveSignal = timeoutController.signal;
  }

  const config: RequestInit = {
    credentials: "include",
    ...options,
    signal: effectiveSignal,
    headers,
  };

  // 4. Thực thi request đến Spring Boot Backend có timeout bảo vệ
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${endpoint}`, config);
  } catch (err: unknown) {
    // Nếu request bị hủy bởi caller (do người dùng gõ từ khóa mới, chuyển tab, hoặc unmount)
    if (options.signal?.aborted) {
      throw err; // Giữ nguyên AbortError để các Hooks bắt và bỏ qua im lặng!
    }
    // Chỉ báo lỗi Timeout nếu thực sự quá thời gian timeout quy định
    if (isTimeout && err instanceof Error && err.name === "AbortError") {
      throw new Error(
        "Kết nối máy chủ Backend quá thời gian quy định (Timeout).",
      );
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }

  // 5. Xử lý khi HTTP Status 401 Unauthorized -> Thực hiện Silent Refresh tự động
  const isGuestAuthMe =
    endpoint.includes("/auth/me") &&
    typeof window !== "undefined" &&
    (
      (endpoint.includes("/admin/") && !localStorage.getItem("apsports_admin_has_session")) ||
      (endpoint.includes("/demo/") && !localStorage.getItem("apsports_logistics_has_session")) ||
      (!endpoint.includes("/admin/") && !endpoint.includes("/demo/") && !localStorage.getItem("apsports_has_session"))
    );

  if (
    response.status === 401 &&
    !isRetry &&
    !endpoint.includes("/auth/login") &&
    !endpoint.includes("/auth/refresh") &&
    !endpoint.includes("/auth/logout") &&
    !isGuestAuthMe
  ) {
    if (!getIsRefreshing()) {
      setIsRefreshing(true);
      let refreshSucceeded = false;
      try {
        const currentPath = typeof window !== "undefined" ? window.location.pathname : "";
        const isDemoRoute = currentPath.startsWith("/demo");
        const isAdminRoute = currentPath.startsWith("/admin");
        const refreshEndpoint = isDemoRoute
          ? `${BASE_URL}/demo/logistics/auth/refresh`
          : isAdminRoute
          ? `${BASE_URL}/admin/auth/refresh`
          : `${BASE_URL}/customer/auth/refresh`;

        const refreshXsrfToken = getCookie("XSRF-TOKEN");
        const refreshRes = await fetch(refreshEndpoint, {
          method: "POST",
          credentials: "include",
          headers: {
            "X-Client-Type": "web",
            ...(refreshXsrfToken ? { "X-XSRF-TOKEN": refreshXsrfToken } : {}),
          },
        });
        if (refreshRes.ok) {
          refreshSucceeded = true;
          onRefreshed(true);
        } else {
          onRefreshed(false);
          // Chỉ xóa phiên & chuyển hướng Login khi máy chủ thực sự từ chối xác thực (401/403).
          if (refreshRes.status === 401 || refreshRes.status === 403) {
            clearSessionAndRedirect(currentPath, endpoint);
            // Nếu là GET request công khai (xem sản phẩm, danh mục...), gọi lại 1 lần dưới quyền khách vãng lai
            const isPublicGet =
              (!options.method || options.method.toUpperCase() === "GET") &&
              !endpoint.includes("/admin/") &&
              !endpoint.includes("/demo/") &&
              !endpoint.includes("/customer/auth/") &&
              !endpoint.includes("/customer/orders") &&
              !endpoint.includes("/customer/profile") &&
              !endpoint.includes("/customer/cart") &&
              !endpoint.includes("/customer/wishlist") &&
              !endpoint.includes("/customer/notifications");
            if (isPublicGet) {
              const guestHeaders = { ...headers };
              delete (guestHeaders as Record<string, string>).Authorization;
              response = await fetch(`${BASE_URL}${endpoint}`, {
                ...config,
                headers: guestHeaders,
              });
            }
          }
        }
      } catch {
        // Lỗi mạng (Failed to fetch / Timeout khi Backend restart): giữ nguyên cookie & session flag.
        onRefreshed(false);
        if (!options.suppressErrorToast && typeof window !== "undefined") {
          toast.error("Không thể kết nối tới máy chủ để làm mới phiên. Vui lòng thử lại.");
        }
        throw new ApiError("Không thể kết nối tới máy chủ Backend.", 0);
      } finally {
        setIsRefreshing(false);
      }

      if (refreshSucceeded) {
        // Retry request ban đầu nằm ngoài khối try/catch của refresh để lỗi mạng lúc retry không bị hiểu nhầm là hết phiên
        const latestXsrf = getCookie("XSRF-TOKEN");
        response = await fetch(`${BASE_URL}${endpoint}`, {
          ...config,
          headers: {
            ...headers,
            ...(requiresCsrf && latestXsrf ? { "X-XSRF-TOKEN": latestXsrf } : {}),
          },
        });
      }
    } else {
      // Đợi request refresh token đang diễn ra hoàn thành
      const succeeded = await subscribeTokenRefresh();
      if (succeeded) {
        const latestXsrf = getCookie("XSRF-TOKEN");
        response = await fetch(`${BASE_URL}${endpoint}`, {
          ...config,
          headers: {
            ...headers,
            ...(requiresCsrf && latestXsrf ? { "X-XSRF-TOKEN": latestXsrf } : {}),
          },
        });
      }
    }
  }

  // 5.5. Tự động Retry 1 lần nếu gặp lỗi 403 Forbidden do CSRF Token hết hạn / chưa đồng bộ
  if (response.status === 403 && requiresCsrf && !isRetry) {
    const latestXsrf = getCookie("XSRF-TOKEN");
    if (latestXsrf && latestXsrf !== xsrfToken) {
      const retryHeaders: HeadersInit = {
        ...(isFormData ? {} : { "Content-Type": "application/json" }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        "X-XSRF-TOKEN": latestXsrf,
        "X-Client-Type": "web",
        ...options.headers,
      };
      response = await fetch(`${BASE_URL}${endpoint}`, {
        ...config,
        headers: retryHeaders,
      });
    }
  }

  // 6. Xử lý khi HTTP Status không thành công (Status 4xx, 5xx)
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    const errorMessage =
      errorData.message || `Lỗi phản hồi hệ thống (${response.status})`;
    const fieldErrors: Record<string, string> | undefined =
      errorData.data &&
      typeof errorData.data === "object" &&
      !Array.isArray(errorData.data)
        ? (errorData.data as Record<string, string>)
        : undefined;

    const shouldSuppressError =
      (options as ApiClientOptions).suppressErrorToast ??
      (endpoint.includes("/auth/me") ||
        endpoint.includes("/auth/refresh") ||
        response.status === 401);

    let displayMessage = errorMessage;
    if (fieldErrors && Object.keys(fieldErrors).length > 0) {
      const details = Array.from(new Set(Object.values(fieldErrors))).join(
        "; ",
      );
      displayMessage = `${errorMessage}: ${details}`;
    }

    if (typeof window !== "undefined" && !shouldSuppressError) {
      toast.error(displayMessage);
    }
    throw new ApiError(displayMessage, response.status, fieldErrors);
  }

  // 7. Trả về kết quả JSON đã đóng gói chuẩn ApiResponse<T>
  const data: ApiResponse<T> = await response.json();

  // 8. Tự động hiển thị Toast thành công ở góc trên bên phải cho các phương thức POST, PUT, DELETE, PATCH hoặc khi được yêu cầu
  const shouldShowSuccess =
    (options as ApiClientOptions).showSuccessToast ?? method !== "GET";

  if (shouldShowSuccess && data.message && typeof window !== "undefined") {
    toast.success(data.message, { id: data.message });
  }

  return data;
}

/**
 * Mở rộng các hàm tiện ích HTTP Methods (get, post, put, patch, delete) cho apiClient
 */
apiClient.get = async <T>(
  endpoint: string,
  options: ApiClientOptions = {},
): Promise<T> => {
  const res = await apiClient<unknown>(endpoint, { ...options, method: "GET" });
  return res as unknown as T;
};

apiClient.post = async <T>(
  endpoint: string,
  data?: unknown,
  options: ApiClientOptions = {},
): Promise<T> => {
  const res = await apiClient<unknown>(endpoint, {
    ...options,
    method: "POST",
    body: data ? JSON.stringify(data) : undefined,
  });
  return res as unknown as T;
};

apiClient.put = async <T>(
  endpoint: string,
  data?: unknown,
  options: ApiClientOptions = {},
): Promise<T> => {
  const res = await apiClient<unknown>(endpoint, {
    ...options,
    method: "PUT",
    body: data ? JSON.stringify(data) : undefined,
  });
  return res as unknown as T;
};

apiClient.patch = async <T>(
  endpoint: string,
  data?: unknown,
  options: ApiClientOptions = {},
): Promise<T> => {
  const res = await apiClient<unknown>(endpoint, {
    ...options,
    method: "PATCH",
    body: data ? JSON.stringify(data) : undefined,
  });
  return res as unknown as T;
};

apiClient.delete = async <T>(
  endpoint: string,
  options: ApiClientOptions = {},
): Promise<T> => {
  const res = await apiClient<unknown>(endpoint, {
    ...options,
    method: "DELETE",
  });
  return res as unknown as T;
};
