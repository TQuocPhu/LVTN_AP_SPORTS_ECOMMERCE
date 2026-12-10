package com.web.ap_sports.ai;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.web.ap_sports.config.GeminiAiConfig;
import com.web.ap_sports.service.ai.GeminiRestClient;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestTemplate;

import java.nio.charset.StandardCharsets;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("Kiểm thử phân tầng đa model & Cooldown thích ứng trên GeminiRestClient")
class GeminiRestClientCascadeTest {

    private static final String URL_PRIMARY = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent";
    private static final String URL_TIER2 = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent";
    private static final String URL_TIER3 = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent";
    private static final String URL_LITE = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent";

    @Mock
    private RestTemplate mainRestTemplate;

    @Mock
    private RestTemplate fastRestTemplate;

    private GeminiAiConfig geminiAiConfig;
    private GeminiRestClient geminiRestClient;

    @BeforeEach
    void setUp() {
        geminiAiConfig = new GeminiAiConfig();
        ReflectionTestUtils.setField(geminiAiConfig, "apiKey", "test-key-dummy");
        ReflectionTestUtils.setField(geminiAiConfig, "baseEndpoint", "https://generativelanguage.googleapis.com/v1beta/models/");
        ReflectionTestUtils.setField(geminiAiConfig, "apiUrl", URL_PRIMARY);
        ReflectionTestUtils.setField(geminiAiConfig, "model", "gemini-3.5-flash");
        ReflectionTestUtils.setField(geminiAiConfig, "cascadeModels", "gemini-3.8-flash,gemini-3.6-flash");
        ReflectionTestUtils.setField(geminiAiConfig, "fallbackModel", "gemini-3.5-flash-lite");
        ReflectionTestUtils.setField(geminiAiConfig, "timeoutSeconds", 10);

        geminiRestClient = new GeminiRestClient(
                geminiAiConfig,
                new ObjectMapper(),
                mainRestTemplate,
                fastRestTemplate
        );
        geminiRestClient.clearCooldowns();
    }

    private String mockGeminiOkBody(String text) {
        try {
            String escapedJsonString = new ObjectMapper().writeValueAsString(text);
            return "{\"candidates\":[{\"content\":{\"parts\":[{\"text\":" + escapedJsonString + "}]}}]}";
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    @Test
    @DisplayName("TC-CASCADE-01: Tầng 1 phản hồi thành công -> Không gọi các tầng dự phòng")
    void testPrimarySuccess_ShouldNotCallFallback() {
        when(mainRestTemplate.exchange(eq(URL_PRIMARY), eq(HttpMethod.POST), any(HttpEntity.class), eq(String.class)))
                .thenReturn(ResponseEntity.ok(mockGeminiOkBody("Trả lời từ Flash tầng 1")));

        String result = geminiRestClient.generateContent("System", "Tư vấn giày", 0.4, 512);

        assertEquals("Trả lời từ Flash tầng 1", result);
        verify(mainRestTemplate, times(1)).exchange(eq(URL_PRIMARY), eq(HttpMethod.POST), any(), eq(String.class));
        verify(mainRestTemplate, never()).exchange(eq(URL_TIER2), any(), any(), eq(String.class));
        verify(mainRestTemplate, never()).exchange(eq(URL_LITE), any(), any(), eq(String.class));
        assertFalse(geminiRestClient.isModelInCooldown(URL_PRIMARY));
    }

    @Test
    @DisplayName("TC-CASCADE-02: Tầng 1 hết quota ngày (429 per day) -> Hạ sang tầng 2 và bỏ qua tầng 1 ở lần kế tiếp")
    void testPrimaryDailyQuota_ShouldCooldownAndCascadeToTier2() {
        HttpClientErrorException tooManyRequestsDaily = HttpClientErrorException.create(
                HttpStatus.TOO_MANY_REQUESTS,
                "Too Many Requests",
                null,
                "{\"error\":{\"message\":\"Quota exceeded for Generate Content API requests per day\"}}".getBytes(StandardCharsets.UTF_8),
                StandardCharsets.UTF_8
        );

        when(mainRestTemplate.exchange(eq(URL_PRIMARY), eq(HttpMethod.POST), any(HttpEntity.class), eq(String.class)))
                .thenThrow(tooManyRequestsDaily);
        when(mainRestTemplate.exchange(eq(URL_TIER2), eq(HttpMethod.POST), any(HttpEntity.class), eq(String.class)))
                .thenReturn(ResponseEntity.ok(mockGeminiOkBody("Trả lời từ tầng 2")));

        String firstResult = geminiRestClient.generateContent("System", "Câu hỏi 1", 0.4, 512);
        assertEquals("Trả lời từ tầng 2", firstResult);
        assertTrue(geminiRestClient.isModelInCooldown(URL_PRIMARY));
        assertFalse(geminiRestClient.isModelInCooldown(URL_TIER2));

        // Lần gọi thứ 2 phải đi thẳng vào URL_TIER2, không chạm URL_PRIMARY đang cooldown
        String secondResult = geminiRestClient.generateContent("System", "Câu hỏi 2", 0.4, 512);
        assertEquals("Trả lời từ tầng 2", secondResult);

        verify(mainRestTemplate, times(1)).exchange(eq(URL_PRIMARY), eq(HttpMethod.POST), any(), eq(String.class));
        verify(mainRestTemplate, times(2)).exchange(eq(URL_TIER2), eq(HttpMethod.POST), any(), eq(String.class));
    }

    @Test
    @DisplayName("TC-CASCADE-03: Toàn bộ tầng Flash đều 404/503 -> Hạ tới chốt chặn cuối Lite và bỏ thinkingConfig")
    @SuppressWarnings("unchecked")
    void testAllUpperTiersFail_ShouldFallbackToLiteWithoutThinkingConfig() {
        HttpClientErrorException notFound = HttpClientErrorException.create(
                HttpStatus.NOT_FOUND, "Not Found", null, new byte[0], StandardCharsets.UTF_8
        );
        HttpServerErrorException unavailable = HttpServerErrorException.create(
                HttpStatus.SERVICE_UNAVAILABLE, "Service Unavailable", null, new byte[0], StandardCharsets.UTF_8
        );

        when(mainRestTemplate.exchange(eq(URL_PRIMARY), eq(HttpMethod.POST), any(HttpEntity.class), eq(String.class)))
                .thenThrow(notFound);
        when(mainRestTemplate.exchange(eq(URL_TIER2), eq(HttpMethod.POST), any(HttpEntity.class), eq(String.class)))
                .thenThrow(unavailable);
        when(mainRestTemplate.exchange(eq(URL_TIER3), eq(HttpMethod.POST), any(HttpEntity.class), eq(String.class)))
                .thenThrow(unavailable);
        when(mainRestTemplate.exchange(eq(URL_LITE), eq(HttpMethod.POST), any(HttpEntity.class), eq(String.class)))
                .thenReturn(ResponseEntity.ok(mockGeminiOkBody("Phản hồi an toàn từ Lite")));

        String result = geminiRestClient.generateContent("System", "Câu hỏi 3", 0.4, 512);
        assertEquals("Phản hồi an toàn từ Lite", result);

        assertTrue(geminiRestClient.isModelInCooldown(URL_PRIMARY));
        assertTrue(geminiRestClient.isModelInCooldown(URL_TIER2));
        assertTrue(geminiRestClient.isModelInCooldown(URL_TIER3));
        assertFalse(geminiRestClient.isModelInCooldown(URL_LITE));

        // Kiểm tra payload gửi tới Lite tuyệt đối không kèm thinkingConfig
        ArgumentCaptor<HttpEntity<Map<String, Object>>> entityCaptor = ArgumentCaptor.forClass(HttpEntity.class);
        verify(mainRestTemplate).exchange(eq(URL_LITE), eq(HttpMethod.POST), entityCaptor.capture(), eq(String.class));
        Map<String, Object> genConfig = (Map<String, Object>) entityCaptor.getValue().getBody().get("generationConfig");
        assertFalse(genConfig.containsKey("thinkingConfig"));

        // Lần gọi tiếp theo khi 3 tầng trên đang cooldown -> gọi thẳng URL_LITE ngay trong 1 lần
        String nextResult = geminiRestClient.generateContent("System", "Câu hỏi 4", 0.4, 512);
        assertEquals("Phản hồi an toàn từ Lite", nextResult);
        verify(mainRestTemplate, times(2)).exchange(eq(URL_LITE), eq(HttpMethod.POST), any(), eq(String.class));
    }

    @Test
    @DisplayName("TC-CASCADE-04: Tầng 1 Timeout (ResourceAccessException) -> Cooldown tầng 1 và chuyển tầng kế tiếp")
    void testPrimaryTimeout_ShouldCooldownAndRetryNextTier() {
        when(mainRestTemplate.exchange(eq(URL_PRIMARY), eq(HttpMethod.POST), any(HttpEntity.class), eq(String.class)))
                .thenThrow(new ResourceAccessException("Read timed out"));
        when(mainRestTemplate.exchange(eq(URL_TIER2), eq(HttpMethod.POST), any(HttpEntity.class), eq(String.class)))
                .thenReturn(ResponseEntity.ok(mockGeminiOkBody("Thành công sau timeout")));

        String result = geminiRestClient.generateContent("System", "Câu hỏi timeout", 0.4, 512);
        assertEquals("Thành công sau timeout", result);
        assertTrue(geminiRestClient.isModelInCooldown(URL_PRIMARY));
    }

    @Test
    @DisplayName("TC-CASCADE-05: Kênh tác vụ nhẹ generateFastContent luôn gọi trực tiếp Lite qua fastRestTemplate")
    void testFastContent_ShouldAlwaysUseFastRestTemplateAndLiteModel() {
        when(fastRestTemplate.exchange(eq(URL_LITE), eq(HttpMethod.POST), any(HttpEntity.class), eq(String.class)))
                .thenReturn(ResponseEntity.ok(mockGeminiOkBody("{\"isViolation\":false}")));

        String result = geminiRestClient.generateFastContent("Mod", "Kiểm tra câu hỏi", 0.1, 128);
        assertEquals("{\"isViolation\":false}", result);

        verify(fastRestTemplate, times(1)).exchange(eq(URL_LITE), eq(HttpMethod.POST), any(), eq(String.class));
        verifyNoInteractions(mainRestTemplate);
    }
}
