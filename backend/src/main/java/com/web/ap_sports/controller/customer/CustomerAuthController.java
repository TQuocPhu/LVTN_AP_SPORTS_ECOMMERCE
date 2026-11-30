package com.web.ap_sports.controller.customer;

import com.web.ap_sports.config.annotation.RateLimit;
import com.web.ap_sports.dto.request.customer.ForgotPasswordRequest;
import com.web.ap_sports.dto.request.customer.GoogleLoginRequest;
import com.web.ap_sports.dto.request.customer.LoginCustomerRequest;
import com.web.ap_sports.dto.request.customer.RegisterCustomerRequest;
import com.web.ap_sports.dto.request.customer.ResetPasswordRequest;
import com.web.ap_sports.dto.response.ApiResponse;
import com.web.ap_sports.dto.response.customer.CustomerLoginResponse;
import com.web.ap_sports.dto.response.customer.UserResponse;
import com.web.ap_sports.service.customer.CustomerAuthService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * Controller xử lý các REST API xác thực dành riêng cho Khách hàng Storefront (/api/v1/customer/auth).
 */
@RestController
@RequestMapping("/api/v1/customer/auth")
@RequiredArgsConstructor
public class CustomerAuthController {

    private final CustomerAuthService customerAuthService;

    /**
     * API Đăng ký tài khoản Khách hàng mới.
     * Rate limit: Tối đa 5 lần / 5 phút per IP (chống spam tạo tài khoản ảo).
     * POST /api/v1/customer/auth/register
     */
    @PostMapping("/register")
    @RateLimit(key = "register", maxRequests = 5, windowSeconds = 300)
    public ResponseEntity<ApiResponse<Void>> register(@Valid @RequestBody RegisterCustomerRequest request) {
        customerAuthService.register(request);
        return ResponseEntity.ok(ApiResponse.success("Đăng ký thành công! Vui lòng kiểm tra email để kích hoạt tài khoản."));
    }

    /**
     * API Kích hoạt tài khoản từ Email link.
     * GET /api/v1/customer/auth/activate?token=...
     */
    @GetMapping("/activate")
    public ResponseEntity<ApiResponse<Void>> activateAccount(@RequestParam("token") String token) {
        customerAuthService.activateAccount(token);
        return ResponseEntity.ok(ApiResponse.success("Kích hoạt tài khoản thành công! Bạn có thể đăng nhập ngay bây giờ."));
    }

    /**
     * API Đăng nhập Khách hàng -> Hỗ trợ Web (Cookies) và Mobile (JSON Tokens via X-Client-Type).
     * Rate limit: Tối đa 5 lần thử / 1 phút per IP (chống Brute Force dò quét mật khẩu).
     * POST /api/v1/customer/auth/login
     */
    @PostMapping("/login")
    @RateLimit(key = "login", maxRequests = 5, windowSeconds = 60)
    public ResponseEntity<ApiResponse<CustomerLoginResponse>> login(
            @Valid @RequestBody LoginCustomerRequest request,
            @RequestHeader(value = "X-Client-Type", required = false) String clientType,
            HttpServletRequest httpRequest,
            HttpServletResponse response) {
        CustomerLoginResponse loginResponse = customerAuthService.login(request, clientType, httpRequest, response);
        return ResponseEntity.ok(ApiResponse.success("Đăng nhập thành công!", loginResponse));
    }

    /**
     * API Đăng nhập Khách hàng bằng Google OAuth2 (Google Identity Services cho Web & Authorization Code cho Mobile).
     * Xác thực chữ ký idToken với Google, tự động tạo mới hoặc hợp nhất tài khoản (Phương án 6A),
     * đồng thời cấp phát cặp Access Token (RS256) và Refresh Token (HMAC-SHA256 xoay vòng).
     * Rate limit: Tối đa 10 lần / 1 phút per IP.
     * POST /api/v1/customer/auth/google
     */
    @PostMapping("/google")
    @RateLimit(key = "google_login", maxRequests = 10, windowSeconds = 60)
    public ResponseEntity<ApiResponse<CustomerLoginResponse>> loginWithGoogle(
            @RequestBody GoogleLoginRequest request,
            @RequestHeader(value = "X-Client-Type", required = false) String clientType,
            HttpServletRequest httpRequest,
            HttpServletResponse response) {
        CustomerLoginResponse loginResponse = customerAuthService.loginWithGoogle(request, clientType, httpRequest, response);
        return ResponseEntity.ok(ApiResponse.success("Đăng nhập bằng Google thành công!", loginResponse));
    }

    /**
     * API Lấy Google OAuth2 Client ID công khai cho Web & Mobile App khởi tạo phiên OAuth2.
     * Tuyệt đối chỉ trả về Client ID công khai (CUSTOMER_ID), không bao giờ trả về Secret Code.
     * GET /api/v1/customer/auth/google/client-id
     */
    @GetMapping("/google/client-id")
    public ResponseEntity<ApiResponse<Map<String, String>>> getGoogleClientId() {
        String clientId = customerAuthService.getGoogleClientId();
        return ResponseEntity.ok(ApiResponse.success("Lấy cấu hình Google Client ID thành công.", Map.of("clientId", clientId)));
    }

    /**
     * API Đăng xuất Khách hàng -> Xóa Cookies và phiên của thiết bị hiện tại.
     * POST /api/v1/customer/auth/logout
     */
    @PostMapping("/logout")
    public ResponseEntity<ApiResponse<Void>> logout(HttpServletRequest request, HttpServletResponse response) {
        customerAuthService.logout(request, response);
        return ResponseEntity.ok(ApiResponse.success("Đăng xuất thành công!"));
    }

    /**
     * API Lấy danh sách các thiết bị/phiên đang đăng nhập của khách hàng.
     * GET /api/v1/customer/auth/sessions
     */
    @GetMapping("/sessions")
    public ResponseEntity<ApiResponse<java.util.List<com.web.ap_sports.dto.response.customer.UserSessionResponse>>> getActiveSessions(HttpServletRequest request) {
        java.util.List<com.web.ap_sports.dto.response.customer.UserSessionResponse> sessions = customerAuthService.getActiveSessions(request);
        return ResponseEntity.ok(ApiResponse.success("Lấy danh sách phiên thiết bị thành công.", sessions));
    }

    /**
     * API Đăng xuất từ xa / Thu hồi phiên làm việc của một thiết bị.
     * DELETE /api/v1/customer/auth/sessions/{deviceToken}
     */
    @DeleteMapping("/sessions/{deviceToken}")
    public ResponseEntity<ApiResponse<Void>> revokeSession(@PathVariable("deviceToken") String deviceToken, HttpServletRequest request) {
        customerAuthService.revokeSession(deviceToken, request);
        return ResponseEntity.ok(ApiResponse.success("Đã đăng xuất khỏi thiết bị thành công."));
    }

    /**
     * API Đăng xuất khỏi tất cả các thiết bị khác (giữ lại phiên hiện tại).
     * DELETE /api/v1/customer/auth/sessions/others
     */
    @DeleteMapping("/sessions/others")
    public ResponseEntity<ApiResponse<Void>> revokeOtherSessions(HttpServletRequest request) {
        customerAuthService.revokeOtherSessions(request);
        return ResponseEntity.ok(ApiResponse.success("Đã đăng xuất khỏi tất cả thiết bị khác."));
    }

    /**
     * API Lấy thông tin người dùng đang đăng nhập.
     * GET /api/v1/customer/auth/me
     */
    @GetMapping("/me")
    public ResponseEntity<ApiResponse<UserResponse>> getCurrentUser(HttpServletRequest request) {
        UserResponse userResponse = customerAuthService.getCurrentUser(request);
        return ResponseEntity.ok(ApiResponse.success("Lấy thông tin người dùng thành công.", userResponse));
    }

    /**
     * API Làm mới Access Token -> Quy tắc Strict Mobile Request Body.
     * Web Client: Đọc token từ HttpOnly Cookie "refreshToken".
     * Mobile Client (X-Client-Type: mobile): BẮT BUỘC gửi refreshToken trong Request Body.
     * POST /api/v1/customer/auth/refresh
     */
    @PostMapping("/refresh")
    public ResponseEntity<ApiResponse<com.web.ap_sports.dto.response.customer.TokenResponse>> refreshToken(
            @RequestHeader(value = "X-Client-Type", required = false) String clientType,
            @CookieValue(value = "refreshToken", required = false) String rtFromCookie,
            @RequestBody(required = false) com.web.ap_sports.dto.request.customer.RefreshTokenRequest mobileBody,
            HttpServletRequest request,
            HttpServletResponse response) {
        String rtFromBody = (mobileBody != null) ? mobileBody.getRefreshToken() : null;
        com.web.ap_sports.dto.response.customer.TokenResponse tokenResponse = customerAuthService.refreshToken(clientType, rtFromCookie, rtFromBody, request, response);
        return ResponseEntity.ok(ApiResponse.success("Làm mới token thành công.", tokenResponse));
    }

    /**
     * API Gửi yêu cầu Quên Mật Khẩu (Sinh Token & Gửi Email).
     * Rate limit: Tối đa 3 lần / 10 phút per IP (chống spam email).
     * POST /api/v1/customer/auth/forgot-password
     */
    @PostMapping("/forgot-password")
    @RateLimit(key = "forgot_password", maxRequests = 3, windowSeconds = 600)
    public ResponseEntity<ApiResponse<Void>> forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
        customerAuthService.forgotPassword(request);
        return ResponseEntity.ok(ApiResponse.success("Yêu cầu đặt lại mật khẩu đã được gửi! Vui lòng kiểm tra hộp thư email của bạn."));
    }

    /**
     * API Đặt Lại Mật Khẩu Mới bằng Token.
     * Rate limit: Tối đa 5 lần / 10 phút per IP.
     * POST /api/v1/customer/auth/reset-password
     */
    @PostMapping("/reset-password")
    @RateLimit(key = "reset_password", maxRequests = 5, windowSeconds = 600)
    public ResponseEntity<ApiResponse<Void>> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        customerAuthService.resetPassword(request);
        return ResponseEntity.ok(ApiResponse.success("Đặt lại mật khẩu thành công! Bạn có thể đăng nhập bằng mật khẩu mới ngay bây giờ."));
    }
}
