package com.web.ap_sports.config;

import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.access.expression.method.DefaultMethodSecurityExpressionHandler;
import org.springframework.security.access.expression.method.MethodSecurityExpressionHandler;
import org.springframework.security.access.hierarchicalroles.RoleHierarchy;
import org.springframework.security.access.hierarchicalroles.RoleHierarchyImpl;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.web.access.expression.DefaultWebSecurityExpressionHandler;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.authentication.www.BasicAuthenticationFilter;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.time.Instant;
import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
@RequiredArgsConstructor
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthenticationFilter;

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    /**
     * Khai báo static Bean cho RoleHierarchy để tránh vướng premature proxying trong Spring Security 6.x.
     * Đồng bộ 100% tên vai trò với UserRole enum (ADMIN, STAFF, WAREHOUSE_MANAGER, CUSTOMER).
     */
    @Bean
    public static RoleHierarchy roleHierarchy() {
        return RoleHierarchyImpl.fromHierarchy(
                "ROLE_ADMIN > ROLE_WAREHOUSE_MANAGER\n" +
                "ROLE_ADMIN > ROLE_STAFF\n" +
                "ROLE_ADMIN > ROLE_CUSTOMER\n" +
                "ROLE_WAREHOUSE_MANAGER > ROLE_CUSTOMER\n" +
                "ROLE_STAFF > ROLE_CUSTOMER"
        );
    }

    @Bean
    public DefaultWebSecurityExpressionHandler customWebSecurityExpressionHandler(RoleHierarchy roleHierarchy) {
        DefaultWebSecurityExpressionHandler expressionHandler = new DefaultWebSecurityExpressionHandler();
        expressionHandler.setRoleHierarchy(roleHierarchy);
        return expressionHandler;
    }

    @Bean
    public static MethodSecurityExpressionHandler methodSecurityExpressionHandler(RoleHierarchy roleHierarchy) {
        DefaultMethodSecurityExpressionHandler expressionHandler = new DefaultMethodSecurityExpressionHandler();
        expressionHandler.setRoleHierarchy(roleHierarchy);
        return expressionHandler;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        CsrfTokenRequestAttributeHandler requestHandler = new CsrfTokenRequestAttributeHandler();
        requestHandler.setCsrfRequestAttributeName(null);

        http
            .csrf(csrf -> csrf
                .csrfTokenRepository(CookieCsrfTokenRepository.withHttpOnlyFalse())
                .csrfTokenRequestHandler(requestHandler)
                .ignoringRequestMatchers(
                    // 1. Miễn trừ Mobile App (X-Client-Type: mobile)
                    request -> "mobile".equalsIgnoreCase(request.getHeader("X-Client-Type")),
                    // 2. Miễn trừ VNPay redirect return & Server-to-Server IPN Webhook
                    request -> request.getRequestURI().contains("/api/v1/customer/orders/vnpay-return")
                            || request.getRequestURI().contains("/api/v1/customer/orders/vnpay-ipn"),
                    // 3. Miễn trừ cả 2 loại WebSocket (Pure WS Mobile & SockJS Handshake của Web)
                    request -> request.getRequestURI().startsWith("/ws"),
                    // 4. Miễn trừ H2 Console dev
                    request -> request.getRequestURI().startsWith("/h2-console"),
                    // 5. Miễn trừ các endpoint Auth (login, google, logout, refresh) dùng HttpOnly Cookie SameSite=Lax
                    request -> request.getRequestURI().startsWith("/api/v1/customer/auth/")
                            || request.getRequestURI().startsWith("/api/v1/admin/auth/")
                )
            )
            .cors(cors -> cors.configurationSource(corsConfigurationSource()))
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .exceptionHandling(exception -> exception
                .authenticationEntryPoint(customAuthenticationEntryPoint())
                .accessDeniedHandler(customAccessDeniedHandler())
            )
            .authorizeHttpRequests(auth -> auth
                // 1. PermitAll: Auth Endpoints, Public Catalog, Public Vouchers, Handshake WebSocket /ws/**, H2 Console, VNPay Return & IPN
                .requestMatchers(
                        "/api/v1/customer/contacts",
                        "/api/v1/customer/vouchers",
                        "/api/v1/customer/vouchers/**",
                        "/api/v1/customer/orders/vnpay-return",
                        "/api/v1/customer/orders/vnpay-ipn",
                        "/api/v1/admin/auth/login",
                        "/api/v1/admin/auth/refresh",
                        "/api/v1/customer/auth/register",
                        "/api/v1/customer/auth/activate",
                        "/api/v1/customer/auth/login",
                        "/api/v1/customer/auth/google",
                        "/api/v1/customer/auth/google/**",
                        "/api/v1/customer/auth/logout",
                        "/api/v1/customer/auth/refresh",
                        "/api/v1/customer/auth/forgot-password",
                        "/api/v1/customer/auth/reset-password",
                        "/api/v1/auth/**",
                        "/api/v1/products",
                        "/api/v1/products/**",
                        "/api/v1/categories",
                        "/api/v1/categories/**",
                        "/api/v1/csrf",
                        "/api/v1/locations",
                        "/api/v1/locations/**",
                        "/api/v1/reviews/product/**",
                        "/api/v1/reviews/summary/**",
                        "/api/v1/demo/logistics/auth/login",
                        "/api/v1/demo/logistics/auth/refresh",
                        "/api/v1/customer/ai/**",
                        "/ws/**",
                        "/h2-console/**"
                ).permitAll()

                // 2. Protected Routes theo Role (Đồng bộ 100% với UserRole enum & DB roles)
                .requestMatchers("/api/v1/customer/auth/me", "/api/v1/customer/auth/sessions", "/api/v1/customer/auth/sessions/**").hasRole("CUSTOMER")
                .requestMatchers("/api/v1/customer/profile/**", "/api/v1/customer/addresses/**", "/api/v1/customer/cart/**", "/api/v1/customer/orders/**", "/api/v1/customer/reviews/**").hasRole("CUSTOMER")
                
                // Admin Auth & Profile
                .requestMatchers("/api/v1/admin/auth/me", "/api/v1/admin/auth/logout", "/api/v1/admin/profile/**").hasAnyRole("ADMIN", "STAFF", "WAREHOUSE_MANAGER")
                
                // Quản lý Mã Giảm Giá (Vouchers): Cho phép ADMIN hoặc người dùng có quyền MANAGE_VOUCHERS
                .requestMatchers("/api/v1/admin/vouchers/**").hasAnyAuthority("ROLE_ADMIN", "MANAGE_VOUCHERS")

                // Chỉ ADMIN mới có quyền quản lý Người dùng (Users), Danh mục (Categories) - CẤM STAFF
                .requestMatchers("/api/v1/admin/users/**", "/api/v1/admin/categories/**").hasRole("ADMIN")
                
                // Quản lý kho (Toàn bộ Kho vận & Yêu cầu nhập kho): Chỉ ADMIN và WAREHOUSE_MANAGER - CẤM STAFF
                .requestMatchers("/api/v1/warehouse/**").hasAnyRole("ADMIN", "WAREHOUSE_MANAGER")

                // Quản lý Sản phẩm: Quản lý kho chỉ có quyền xem (GET) phục vụ lập phiếu kho; Thêm/Sửa/Xóa chỉ dành cho ADMIN và STAFF
                .requestMatchers(HttpMethod.GET, "/api/v1/admin/products/**").hasAnyRole("ADMIN", "STAFF", "WAREHOUSE_MANAGER")
                .requestMatchers("/api/v1/admin/products/**").hasAnyRole("ADMIN", "STAFF")

                // Các chức năng Admin còn lại (Đơn hàng, CSKH, Báo cáo)
                .requestMatchers("/api/v1/admin/**").hasAnyRole("ADMIN", "STAFF", "WAREHOUSE_MANAGER")
                .requestMatchers("/api/v1/staff/**").hasAnyRole("ADMIN", "STAFF")
                .requestMatchers("/api/v1/demo/logistics/**").hasAnyRole("GHN_STATION", "GHN_SHIPPER")

                // 3. Mặc định tất cả các request khác phải được xác thực
                .anyRequest().authenticated()
            )
            .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class)
            .addFilterAfter(new CsrfCookieFilter(), org.springframework.security.web.csrf.CsrfFilter.class);

        return http.build();
    }

    @Bean
    public AuthenticationEntryPoint customAuthenticationEntryPoint() {
        return (request, response, authException) -> {
            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.setCharacterEncoding("UTF-8");
            String json = String.format(
                    "{\"status\":401,\"message\":\"Chưa đăng nhập hoặc phiên làm việc hết hạn.\",\"timestamp\":\"%s\"}",
                    Instant.now().toString()
            );
            response.getWriter().write(json);
        };
    }

    @Bean
    public AccessDeniedHandler customAccessDeniedHandler() {
        return (request, response, accessDeniedException) -> {
            response.setStatus(HttpServletResponse.SC_FORBIDDEN);
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.setCharacterEncoding("UTF-8");
            String json = String.format(
                    "{\"status\":403,\"message\":\"Bạn không có quyền truy cập tài nguyên này.\",\"timestamp\":\"%s\"}",
                    Instant.now().toString()
            );
            response.getWriter().write(json);
        };
    }

    @org.springframework.beans.factory.annotation.Value("${app.cors.allowed-origins:http://localhost:3000,http://localhost:3001}")
    private List<String> allowedOrigins;

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOrigins(allowedOrigins);
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"));
        config.setAllowedHeaders(List.of(
                "Authorization", "Cache-Control", "Content-Type", "X-Client-Type",
                "Accept", "X-Demo-Key", "x-demo-key", "X-XSRF-TOKEN", "x-xsrf-token"
        ));
        config.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }
}
