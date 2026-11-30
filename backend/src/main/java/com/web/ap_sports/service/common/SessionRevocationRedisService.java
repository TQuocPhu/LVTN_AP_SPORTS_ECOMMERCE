package com.web.ap_sports.service.common;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.time.Duration;

/**
 * Service quản lý danh sách thiết bị bị thu hồi phiên tức thì (Instant Session Revocation) trên Redis.
 * Giúp vô hiệu hóa Access Token của thiết bị bị đăng xuất từ xa ngay lập tức (< 1ms)
 * mà không cần truy vấn PostgreSQL ở mỗi HTTP Request.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class SessionRevocationRedisService {

    private final StringRedisTemplate stringRedisTemplate;

    @Value("${app.security.revoked-device-key-prefix:}")
    private String revokedDeviceKeyPrefix;

    /**
     * Đánh dấu một thiết bị của người dùng đã bị thu hồi phiên tạm thời trong khoảng thời gian sống của Access Token.
     */
    public void markDeviceRevoked(Long userId, String deviceId, long ttlMs) {
        if (!StringUtils.hasText(revokedDeviceKeyPrefix) || userId == null || !StringUtils.hasText(deviceId) || ttlMs <= 0) {
            return;
        }
        try {
            String key = buildKey(userId, deviceId);
            stringRedisTemplate.opsForValue().set(key, "1", Duration.ofMillis(ttlMs));
        } catch (Exception ex) {
            log.warn("Không thể ghi cờ thu hồi thiết bị lên Redis (userId={}, deviceId={}): {}", userId, deviceId, ex.getMessage());
        }
    }

    /**
     * Xóa cờ thu hồi khi người dùng đăng nhập lại hợp lệ trên chính thiết bị này.
     */
    public void clearDeviceRevoked(Long userId, String deviceId) {
        if (!StringUtils.hasText(revokedDeviceKeyPrefix) || userId == null || !StringUtils.hasText(deviceId)) {
            return;
        }
        try {
            stringRedisTemplate.delete(buildKey(userId, deviceId));
        } catch (Exception ex) {
            log.warn("Không thể xóa cờ thu hồi thiết bị trên Redis (userId={}, deviceId={}): {}", userId, deviceId, ex.getMessage());
        }
    }

    /**
     * Kiểm tra xem thiết bị hiện tại của người dùng có nằm trong danh sách bị đăng xuất từ xa hay không.
     */
    public boolean isDeviceRevoked(Long userId, String deviceId) {
        if (!StringUtils.hasText(revokedDeviceKeyPrefix) || userId == null || !StringUtils.hasText(deviceId)) {
            return false;
        }
        try {
            return Boolean.TRUE.equals(stringRedisTemplate.hasKey(buildKey(userId, deviceId)));
        } catch (Exception ex) {
            // Fallback an toàn nếu Redis tạm thời gián đoạn để không làm sập toàn bộ hệ thống
            log.warn("Không thể kiểm tra cờ thu hồi thiết bị trên Redis: {}", ex.getMessage());
            return false;
        }
    }

    private String buildKey(Long userId, String deviceId) {
        return revokedDeviceKeyPrefix.trim() + userId + ":" + deviceId.trim();
    }
}
