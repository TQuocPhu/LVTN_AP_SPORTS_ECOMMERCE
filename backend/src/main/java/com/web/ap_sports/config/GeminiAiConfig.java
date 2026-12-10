package com.web.ap_sports.config;

import lombok.Getter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestTemplate;

import java.time.Duration;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;

/**
 * Cấu hình bảo mật và kết nối Google Gemini Flash API theo kiến trúc phân tầng đa model.
 * Nạp thông tin cấu hình từ application.yml và biến môi trường .env.
 * Tuyệt đối không để lộ API Key ra phía client.
 */
@Configuration
@Getter
public class GeminiAiConfig {

    @Value("${app.gemini.api-key:}")
    private String apiKey;

    @Value("${app.gemini.base-endpoint:}")
    private String baseEndpoint;

    @Value("${app.gemini.api-url:}")
    private String apiUrl;

    @Value("${app.gemini.model:}")
    private String model;

    @Value("${app.gemini.cascade-models:}")
    private String cascadeModels;

    @Value("${app.gemini.fallback-model:}")
    private String fallbackModel;

    @Value("${app.gemini.timeout-seconds:10}")
    private int timeoutSeconds;

    /**
     * Khởi tạo RestTemplate chuyên dụng gọi Google Gemini API cho luồng trả lời chính
     * với thiết lập Timeout chặt (kết nối 4s, đọc tối thiểu 5s / mặc định 10s) để kịp rớt tầng khi model chính nghẽn.
     */
    @Bean(name = "geminiRestTemplate")
    public RestTemplate geminiRestTemplate() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout((int) Duration.ofSeconds(4).toMillis());
        factory.setReadTimeout((int) Duration.ofSeconds(Math.max(5, timeoutSeconds)).toMillis());
        return new RestTemplate(factory);
    }

    /**
     * RestTemplate timeout ngắn (kết nối 3s, đọc 6s) dành riêng cho các tác vụ phụ trợ nhẹ
     * như bóc tách Search Intent và kiểm duyệt ngữ nghĩa bằng model flash-lite.
     */
    @Bean(name = "fastGeminiRestTemplate")
    public RestTemplate fastGeminiRestTemplate() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout((int) Duration.ofSeconds(3).toMillis());
        factory.setReadTimeout((int) Duration.ofSeconds(6).toMillis());
        return new RestTemplate(factory);
    }

    /**
     * Trả về danh sách các model phân tầng trung gian theo thứ tự ưu tiên cấu hình.
     */
    public List<String> getCascadeModelList() {
        if (cascadeModels == null || cascadeModels.isBlank()) {
            return Collections.emptyList();
        }
        return Arrays.stream(cascadeModels.split(","))
                .map(String::trim)
                .filter(s -> !s.isBlank())
                .toList();
    }

    /**
     * Tạo URL generateContent chuẩn từ tên model dựa trên baseEndpoint cấu hình trong .env (hoặc giữ nguyên nếu đã là URL đầy đủ).
     */
    public String buildModelApiUrl(String modelOrUrl) {
        if (modelOrUrl == null || modelOrUrl.isBlank()) {
            return "";
        }
        String trimmed = modelOrUrl.trim();
        if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
            return trimmed;
        }
        if (baseEndpoint == null || baseEndpoint.isBlank()) {
            return "";
        }
        String normalizedBase = baseEndpoint.trim();
        if (!normalizedBase.endsWith("/")) {
            normalizedBase += "/";
        }
        return normalizedBase + trimmed + ":generateContent";
    }

    public String getFallbackApiUrl() {
        return buildModelApiUrl(fallbackModel);
    }
}
