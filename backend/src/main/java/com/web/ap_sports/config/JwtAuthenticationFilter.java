package com.web.ap_sports.config;

import com.web.ap_sports.entity.User;
import com.web.ap_sports.enums.UserStatus;
import com.web.ap_sports.repository.UserRepository;
import com.web.ap_sports.service.common.SessionRevocationRedisService;
import com.web.ap_sports.util.CookieUtils;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.lang.NonNull;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Collections;
import java.util.List;
import java.util.Optional;

/**
 * Filter xác thực JWT Access Token cho mỗi HTTP Request.
 * Đọc token từ HttpOnly Cookie "accessToken" hoặc Header "Authorization: Bearer <token>".
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private final JwtTokenProvider jwtTokenProvider;
    private final UserRepository userRepository;

    @Autowired(required = false)
    private SessionRevocationRedisService sessionRevocationRedisService;

    @Override
    protected void doFilterInternal(
            @NonNull HttpServletRequest request,
            @NonNull HttpServletResponse response,
            @NonNull FilterChain filterChain
    ) throws ServletException, IOException {
        try {
            String jwt = getJwtFromRequest(request);

            if (StringUtils.hasText(jwt) && jwtTokenProvider.validateToken(jwt)) {
                Long userId = jwtTokenProvider.getUserIdFromToken(jwt);
                String email = jwtTokenProvider.getEmailFromToken(jwt);
                String role = jwtTokenProvider.getRoleFromToken(jwt);

                if (userId != null) {
                    Optional<User> userOpt = userRepository.findById(userId);
                    if (userOpt.isPresent() && userOpt.get().getStatus() != UserStatus.active) {
                        log.warn("Chặn truy cập từ tài khoản ID [{}] ({}) do trạng thái là [{}]", userId, email, userOpt.get().getStatus());
                        response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                        response.setContentType("application/json;charset=UTF-8");
                        response.getWriter().write("{\"status\":403,\"message\":\"Tài khoản của bạn đã bị khóa hoặc tạm dừng hoạt động. Vui lòng liên hệ bộ phận hỗ trợ.\",\"success\":false}");
                        return;
                    }

                    // Kiểm tra thu hồi phiên tức thì trên Redis nếu thiết bị này đã bị đăng xuất từ xa
                    String tokenDeviceId = jwtTokenProvider.getDeviceIdFromToken(jwt);
                    if (sessionRevocationRedisService != null
                            && StringUtils.hasText(tokenDeviceId)
                            && sessionRevocationRedisService.isDeviceRevoked(userId, tokenDeviceId)) {
                        log.info("Chặn Access Token do thiết bị [{}] của user ID [{}] đã bị đăng xuất từ xa.", tokenDeviceId, userId);
                        // Xóa sạch HttpOnly Cookie trên trình duyệt ngay lập tức để các trang công khai không bị dính 401
                        CookieUtils.deleteCookie(response, CookieUtils.ACCESS_TOKEN_COOKIE_NAME);
                        CookieUtils.deleteCookie(response, CookieUtils.REFRESH_TOKEN_COOKIE_NAME);
                        response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                        response.setContentType("application/json;charset=UTF-8");
                        response.getWriter().write("{\"status\":401,\"message\":\"Phiên đăng nhập trên thiết bị này đã bị đăng xuất từ xa. Vui lòng đăng nhập lại.\",\"success\":false}");
                        return;
                    }
                }

                if (email != null && role != null) {
                    // Đảm bảo role có tiền tố ROLE_ cho Spring Security Authority
                    String authorityName = role.startsWith("ROLE_") ? role : "ROLE_" + role;
                    List<SimpleGrantedAuthority> authorities = Collections.singletonList(
                            new SimpleGrantedAuthority(authorityName)
                    );

                    UsernamePasswordAuthenticationToken authentication =
                            new UsernamePasswordAuthenticationToken(email, null, authorities);
                    authentication.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));

                    SecurityContextHolder.getContext().setAuthentication(authentication);
                    log.debug("Đã thiết lập SecurityContext cho user ID: {}, email: {}, role: {}", userId, email, authorityName);
                }
            }
        } catch (Exception ex) {
            log.error("Không thể thiết lập xác thực người dùng trong SecurityContext", ex);
        }

        filterChain.doFilter(request, response);
    }

    /**
     * Lấy token từ Cookie "accessToken" hoặc Header "Authorization".
     */
    private String getJwtFromRequest(HttpServletRequest request) {
        // 1. Kiểm tra Cookie trước
        if (request.getCookies() != null) {
            for (Cookie cookie : request.getCookies()) {
                if ("accessToken".equals(cookie.getName()) && StringUtils.hasText(cookie.getValue())) {
                    return cookie.getValue();
                }
            }
        }

        // 2. Dự phòng: Kiểm tra Header Authorization
        String bearerToken = request.getHeader("Authorization");
        if (StringUtils.hasText(bearerToken) && bearerToken.startsWith("Bearer ")) {
            return bearerToken.substring(7);
        }

        return null;
    }
}
