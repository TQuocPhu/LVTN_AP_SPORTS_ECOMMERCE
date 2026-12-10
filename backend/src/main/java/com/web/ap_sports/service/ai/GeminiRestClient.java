package com.web.ap_sports.service.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.web.ap_sports.config.GeminiAiConfig;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.RestTemplate;

import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Service Connector giao tiếp trực tiếp với Google Gemini Flash REST API theo kiến trúc phân tầng (Model Cascade).
 * Hỗ trợ:
 * 1. Trường system_instruction chuẩn hóa của Google Gemini.
 * 2. Chuẩn hóa lịch sử hội thoại (luân phiên user/model nghiêm ngặt, loại bỏ tin nhắn rỗng) tránh lỗi 400 INVALID_ARGUMENT.
 * 3. Tự động gỡ bỏ thinkingConfig khi gọi dòng model Lite (flash-lite) vì model Lite không nhận thinkingBudget=0.
 * 4. Phân tầng đa model (Primary Flash -> Cascade Flash -> Flash Lite) kèm Cooldown thích ứng theo loại lỗi (404 / 429 RPD / 429 RPM / 503 / Timeout).
 * 5. Kênh gọi nhanh generateFastContent dành riêng cho tác vụ phụ trợ (Intent / Moderation) dùng flash-lite timeout ngắn 4s.
 */
@Service
@Slf4j
public class GeminiRestClient {

    private static final long COOLDOWN_NOT_FOUND_MS = 6L * 60 * 60 * 1000L;   // 6 giờ nếu model 404/403
    private static final long COOLDOWN_DAILY_QUOTA_MS = 30L * 60 * 1000L;     // 30 phút nếu hết quota ngày (RPD)
    private static final long COOLDOWN_RATE_LIMIT_MS = 2L * 60 * 1000L;       // 2 phút nếu chạm ngưỡng phút (RPM)
    private static final long COOLDOWN_UNAVAILABLE_MS = 5L * 60 * 1000L;      // 5 phút nếu 503 hoặc Timeout/I/O
    private static final long ELAPSED_FAST_FALLBACK_BUDGET_MS = 8_000L;       // Quá 8s ở tầng trên -> nhảy thẳng xuống chốt chặn cuối

    private final GeminiAiConfig geminiAiConfig;
    private final ObjectMapper objectMapper;
    private final RestTemplate restTemplate;
    private final RestTemplate fastRestTemplate;

    public GeminiRestClient(
            GeminiAiConfig geminiAiConfig,
            ObjectMapper objectMapper,
            @Qualifier("geminiRestTemplate") RestTemplate restTemplate,
            @Qualifier("fastGeminiRestTemplate") RestTemplate fastRestTemplate
    ) {
        this.geminiAiConfig = geminiAiConfig;
        this.objectMapper = objectMapper;
        this.restTemplate = restTemplate;
        this.fastRestTemplate = fastRestTemplate;
    }

    /**
     * Bản đồ lưu thời điểm hết cooldown (epoch ms) theo từng URL model trong chuỗi phân tầng,
     * giúp bỏ qua ngay model đang lỗi/hết quota để đi thẳng xuống tầng khỏe mạnh mà không mất độ trễ chờ lỗi lặp lại.
     */
    private final ConcurrentHashMap<String, Long> modelCooldownUntil = new ConcurrentHashMap<>();

    public record GeminiMessage(String role, String text) {}

    /**
     * Gọi nhanh Gemini Flash Lite cho các tác vụ phụ trợ nhẹ (bóc tách Intent, kiểm duyệt nội dung).
     * Dùng fastRestTemplate (timeout đọc 4s, không retry) để không làm chậm luồng chính hay ngốn quota API Key.
     * Trả về chuỗi rỗng "" nếu lỗi hoặc timeout để caller dùng fallback cục bộ.
     */
    public String generateFastContent(String systemInstruction, String userPrompt, double temperature, int maxOutputTokens) {
        String apiKey = geminiAiConfig.getApiKey();
        if (apiKey == null || apiKey.isBlank() || userPrompt == null || userPrompt.isBlank()) {
            return "";
        }

        String fallbackUrl = normalizeFallbackGeminiUrl(geminiAiConfig.getFallbackApiUrl());
        if (fallbackUrl.isBlank()) {
            log.warn("Chưa cấu hình GEMINI_FALLBACK_MODEL hoặc GEMINI_BASE_ENDPOINT trong .env cho tác vụ nhanh.");
            return "";
        }

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("X-goog-api-key", apiKey);

        Map<String, Object> requestBody = new LinkedHashMap<>();
        if (systemInstruction != null && !systemInstruction.isBlank()) {
            requestBody.put("system_instruction", Map.of(
                    "parts", List.of(Map.of("text", systemInstruction.trim()))
            ));
        }
        requestBody.put("contents", List.of(Map.of(
                "role", "user",
                "parts", List.of(Map.of("text", userPrompt.trim()))
        )));

        Map<String, Object> generationConfig = new LinkedHashMap<>();
        generationConfig.put("temperature", Math.max(0.0, Math.min(1.0, temperature)));
        generationConfig.put("maxOutputTokens", Math.max(32, Math.min(1024, maxOutputTokens)));
        requestBody.put("generationConfig", generationConfig);

        try {
            long startTime = System.currentTimeMillis();
            ResponseEntity<String> response = fastRestTemplate.exchange(
                    fallbackUrl,
                    HttpMethod.POST,
                    new HttpEntity<>(requestBody, headers),
                    String.class
            );
            long duration = System.currentTimeMillis() - startTime;
            log.debug("Gemini Fast AI phản hồi trong {} ms (URL: {})", duration, fallbackUrl);
            if (response.getStatusCode().is2xxSuccessful() && response.getBody() != null) {
                String extracted = extractTextFromResponse(response.getBody());
                return extracted != null ? extracted : "";
            }
        } catch (Exception ex) {
            log.warn("Gemini Fast AI lỗi/timeout (bỏ qua sang fallback cục bộ): {}", ex.getMessage());
        }
        return "";
    }

    /**
     * Gọi Gemini Flash với một câu hỏi đơn lẻ (Single-turn).
     */
    public String generateContent(String systemInstruction, String userPrompt, double temperature, int maxOutputTokens) {
        List<GeminiMessage> messages = new ArrayList<>();
        messages.add(new GeminiMessage("user", userPrompt));
        return generateChatContent(systemInstruction, messages, temperature, maxOutputTokens);
    }

    /**
     * Gọi Gemini Flash với lịch sử hội thoại nhiều lượt (Multi-turn chat) theo chuỗi phân tầng đa model.
     * Tự động hạ tầng (Primary Flash -> Cascade Flash -> Flash Lite) kèm Cooldown thích ứng theo loại lỗi.
     */
    public String generateChatContent(String systemInstruction, List<GeminiMessage> conversationHistory, double temperature, int maxOutputTokens) {
        String apiKey = geminiAiConfig.getApiKey();
        if (apiKey == null || apiKey.isBlank()) {
            log.error("Google Gemini API Key chưa được cấu hình trong backend/.env");
            return "Tính năng AI đang được bảo trì hoặc chưa cấu hình API Key. Vui lòng thử lại sau.";
        }

        // Chuẩn hóa danh sách contents: đảm bảo bắt đầu bằng "user", luân phiên user/model và không có text rỗng
        List<Map<String, Object>> normalizedContents = buildNormalizedContents(conversationHistory, false);
        if (normalizedContents.isEmpty()) {
            return "Dạ anh/chị vui lòng nhập nội dung câu hỏi để em hỗ trợ tư vấn nhé ạ!";
        }

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("X-goog-api-key", apiKey);

        long now = System.currentTimeMillis();
        String fallbackUrl = normalizeFallbackGeminiUrl(geminiAiConfig.getFallbackApiUrl());
        List<String> activeTiers = selectActiveTiers(resolveTierUrls(fallbackUrl), fallbackUrl, now);
        if (activeTiers.isEmpty()) {
            log.error("Chưa cấu hình endpoint Gemini (GEMINI_API_URL / GEMINI_BASE_ENDPOINT) trong backend/.env");
            return "Tính năng AI đang được bảo trì hoặc chưa cấu hình endpoint. Vui lòng thử lại sau.";
        }

        boolean forceSingleTurn = false;
        boolean disableThinkingConfig = false;
        long requestStartedAt = System.currentTimeMillis();

        for (int i = 0; i < activeTiers.size(); i++) {
            String currentUrl = activeTiers.get(i);
            int attempt = i + 1;
            boolean isLastTier = (i == activeTiers.size() - 1) || currentUrl.equals(fallbackUrl);
            boolean isLiteModel = currentUrl.toLowerCase(Locale.ROOT).contains("lite");

            // Nếu tầng trên đã tốn quá ngân sách thời gian chờ lỗi (ví dụ Timeout 10s), bỏ qua các tầng Flash giữa để nhảy thẳng xuống chốt chặn Lite
            if (i > 0 && !isLastTier && (System.currentTimeMillis() - requestStartedAt) >= ELAPSED_FAST_FALLBACK_BUDGET_MS) {
                log.info("Đã chờ {} ms ở tầng trước, nhảy thẳng xuống model chốt chặn cuối ({})...",
                        System.currentTimeMillis() - requestStartedAt, extractModelSlug(fallbackUrl));
                continue;
            }

            List<Map<String, Object>> activeContents = forceSingleTurn
                    ? buildNormalizedContents(conversationHistory, true)
                    : normalizedContents;

            Map<String, Object> requestBody = buildGenerationRequestBody(
                    systemInstruction, activeContents, temperature, maxOutputTokens, isLiteModel || disableThinkingConfig
            );
            HttpEntity<Map<String, Object>> entity = new HttpEntity<>(requestBody, headers);

            try {
                long callStart = System.currentTimeMillis();
                ResponseEntity<String> response = restTemplate.exchange(
                        currentUrl,
                        HttpMethod.POST,
                        entity,
                        String.class
                );
                long duration = System.currentTimeMillis() - callStart;
                log.info("Gemini AI phản hồi thành công trong {} ms (Tầng {}/{}: {}, HTTP: {})",
                        duration, attempt, activeTiers.size(), extractModelSlug(currentUrl), response.getStatusCode());

                if (response.getStatusCode().is2xxSuccessful() && response.getBody() != null) {
                    String extracted = extractTextFromResponse(response.getBody());
                    if (extracted != null && !extracted.isBlank()) {
                        return extracted;
                    }
                }

                log.warn("Gemini API trả về phản hồi rỗng hoặc mã HTTP không mong muốn: {}", response.getStatusCode());
                return "Hệ thống AI hiện đang bận xử lý, bạn vui lòng thử lại sau giây lát nhé.";

            } catch (HttpStatusCodeException ex) {
                int status = ex.getStatusCode().value();
                String errorBody = ex.getResponseBodyAsString();

                // Đặt cooldown thích ứng theo lỗi cho các tầng trên (không khóa cứng chốt chặn cuối)
                if (!currentUrl.equals(fallbackUrl)) {
                    long cooldownMs = resolveCooldownMs(status, errorBody);
                    if (cooldownMs > 0) {
                        markModelCooldown(currentUrl, cooldownMs, "HTTP " + status);
                    }
                }

                // Nếu gặp 400 BAD_REQUEST, tắt thinkingConfig và rút gọn lịch sử hội thoại khi thử tầng kế tiếp
                if (status == 400) {
                    disableThinkingConfig = true;
                    forceSingleTurn = true;
                }

                if ((status == 503 || status == 429 || status == 404 || status == 403 || status == 400) && !isLastTier) {
                    log.warn("Google Gemini phản hồi HTTP {} tại tầng {}/{} ({}). Tự động hạ tầng ngay...",
                            status, attempt, activeTiers.size(), extractModelSlug(currentUrl));
                    continue;
                }

                log.error("Lỗi HTTP khi gọi Google Gemini API (Tầng {}/{}: {}): {} - Body: {}",
                        attempt, activeTiers.size(), extractModelSlug(currentUrl), ex.getStatusCode(), errorBody);
                return "Hệ thống AI đang tạm thời gián đoạn kết nối. Vui lòng thử lại sau ít phút.";

            } catch (org.springframework.web.client.ResourceAccessException ex) {
                if (!currentUrl.equals(fallbackUrl)) {
                    markModelCooldown(currentUrl, COOLDOWN_UNAVAILABLE_MS, "Timeout/I/O");
                }
                log.warn("Google Gemini bị timeout/I/O tại tầng {}/{} ({}): {}",
                        attempt, activeTiers.size(), extractModelSlug(currentUrl), ex.getMessage());
                if (!isLastTier) {
                    log.info("Chuyển sang tầng dự phòng sau khi tầng {} bị timeout...", extractModelSlug(currentUrl));
                    continue;
                }
                log.error("Hết số tầng kết nối Google Gemini do Timeout.");
                return "Xin lỗi, kết nối tới trợ lý AI mất nhiều thời gian hơn dự kiến. Bạn vui lòng thử lại sau giây lát nhé.";

            } catch (Exception ex) {
                log.error("Lỗi ngoại lệ khi giao tiếp với Gemini API: {}", ex.getMessage(), ex);
                return "Xin lỗi, hiện không thể kết nối tới trợ lý AI. Vui lòng thử lại sau.";
            }
        }

        return "Hệ thống AI đang tạm thời gián đoạn kết nối do nhu cầu truy cập tăng cao. Vui lòng thử lại sau ít phút.";
    }

    /**
     * Xây dựng payload chuẩn cho Gemini API (tự động bỏ thinkingBudget=0 với dòng Lite hoặc khi đã tắt cờ).
     */
    private Map<String, Object> buildGenerationRequestBody(
            String systemInstruction,
            List<Map<String, Object>> contents,
            double temperature,
            int maxOutputTokens,
            boolean skipThinkingConfig
    ) {
        Map<String, Object> requestBody = new LinkedHashMap<>();
        if (systemInstruction != null && !systemInstruction.isBlank()) {
            requestBody.put("system_instruction", Map.of(
                    "parts", List.of(Map.of("text", systemInstruction.trim()))
            ));
        }
        requestBody.put("contents", contents);

        Map<String, Object> generationConfig = new LinkedHashMap<>();
        generationConfig.put("temperature", Math.max(0.0, Math.min(1.0, temperature)));
        generationConfig.put("maxOutputTokens", Math.max(32, Math.min(4096, maxOutputTokens)));
        if (!skipThinkingConfig) {
            generationConfig.put("thinkingConfig", Map.of("thinkingBudget", 0));
        }
        requestBody.put("generationConfig", generationConfig);
        return requestBody;
    }

    /**
     * Xây dựng chuỗi phân tầng model theo thứ tự: Primary Flash -> Cascade Flash -> Flash Lite (chốt chặn cuối).
     */
    private List<String> resolveTierUrls(String fallbackUrl) {
        Set<String> ordered = new LinkedHashSet<>();
        String primaryUrl = normalizePrimaryGeminiUrl(geminiAiConfig.getApiUrl());
        if (!primaryUrl.isBlank()) {
            ordered.add(primaryUrl);
        }
        for (String model : geminiAiConfig.getCascadeModelList()) {
            String tierUrl = geminiAiConfig.buildModelApiUrl(model);
            if (!tierUrl.isBlank() && !tierUrl.equals(fallbackUrl)) {
                ordered.add(tierUrl);
            }
        }
        if (!fallbackUrl.isBlank()) {
            ordered.add(fallbackUrl);
        }
        return new ArrayList<>(ordered);
    }

    /**
     * Lọc bỏ các model tầng trên đang trong thời gian cooldown; luôn đảm bảo chốt chặn cuối (Flash Lite) khả dụng.
     */
    private List<String> selectActiveTiers(List<String> allTiers, String fallbackUrl, long now) {
        List<String> active = new ArrayList<>();
        for (String url : allTiers) {
            if (url.equals(fallbackUrl)) {
                continue;
            }
            Long until = modelCooldownUntil.get(url);
            if (until == null || now >= until) {
                if (until != null) {
                    modelCooldownUntil.remove(url, until);
                }
                active.add(url);
            }
        }
        if (!fallbackUrl.isBlank()) {
            active.add(fallbackUrl);
        }
        return active;
    }

    /**
     * Xác định thời gian cooldown thích ứng theo mã lỗi HTTP và nội dung quota trả về từ Google.
     */
    private long resolveCooldownMs(int status, String errorBody) {
        if (status == 404 || status == 403) {
            return COOLDOWN_NOT_FOUND_MS;
        }
        if (status == 429) {
            String lower = errorBody != null ? errorBody.toLowerCase(Locale.ROOT) : "";
            boolean isDailyLimit = lower.contains("perday")
                    || lower.contains("per_day")
                    || lower.contains("per day")
                    || lower.contains("daily")
                    || lower.contains("requests_per_day")
                    || lower.contains("requests per day")
                    || lower.contains("rpd");
            return isDailyLimit ? COOLDOWN_DAILY_QUOTA_MS : COOLDOWN_RATE_LIMIT_MS;
        }
        if (status == 503) {
            return COOLDOWN_UNAVAILABLE_MS;
        }
        return 0L;
    }

    private void markModelCooldown(String url, long durationMs, String reason) {
        long until = System.currentTimeMillis() + durationMs;
        modelCooldownUntil.put(url, until);
        log.info("Đặt cooldown {} giây cho model {} (lý do: {})", durationMs / 1000L, extractModelSlug(url), reason);
    }

    /**
     * Kiểm tra một model/URL có đang trong giai đoạn tạm nghỉ hay không (hỗ trợ kiểm thử và giám sát).
     */
    public boolean isModelInCooldown(String modelUrl) {
        Long until = modelCooldownUntil.get(modelUrl);
        return until != null && System.currentTimeMillis() < until;
    }

    /**
     * Xóa toàn bộ trạng thái cooldown hiện tại (phục vụ kiểm thử hoặc reset cấu hình).
     */
    public void clearCooldowns() {
        modelCooldownUntil.clear();
    }

    private String extractModelSlug(String url) {
        if (url == null || url.isBlank()) {
            return "unknown";
        }
        int modelsIdx = url.indexOf("/models/");
        if (modelsIdx >= 0) {
            String tail = url.substring(modelsIdx + "/models/".length());
            int colonIdx = tail.indexOf(':');
            return colonIdx > 0 ? tail.substring(0, colonIdx) : tail;
        }
        return url;
    }

    /**
     * Chuẩn hóa danh sách hội thoại gửi lên Gemini:
     * - Bỏ qua mọi tin nhắn null hoặc rỗng.
     * - Bỏ qua các tin nhắn "model" đứng đầu (Gemini bắt buộc lượt đầu tiên trong contents phải là "user").
     * - Gộp các tin nhắn liên tiếp cùng role ("user"-"user" hoặc "model"-"model") để đảm bảo luân phiên tuyệt đối.
     */
    private List<Map<String, Object>> buildNormalizedContents(List<GeminiMessage> conversationHistory, boolean singleTurnOnly) {
        if (conversationHistory == null || conversationHistory.isEmpty()) {
            return Collections.emptyList();
        }

        if (singleTurnOnly) {
            for (int i = conversationHistory.size() - 1; i >= 0; i--) {
                GeminiMessage msg = conversationHistory.get(i);
                if (msg != null && msg.text() != null && !msg.text().isBlank()) {
                    String role = ("model".equalsIgnoreCase(msg.role()) || "bot".equalsIgnoreCase(msg.role())) ? "model" : "user";
                    if ("user".equals(role)) {
                        return List.of(Map.of(
                                "role", "user",
                                "parts", List.of(Map.of("text", msg.text().trim()))
                        ));
                    }
                }
            }
        }

        List<GeminiMessage> cleaned = new ArrayList<>();
        for (GeminiMessage msg : conversationHistory) {
            if (msg == null || msg.text() == null || msg.text().isBlank()) {
                continue;
            }
            String role = ("model".equalsIgnoreCase(msg.role()) || "bot".equalsIgnoreCase(msg.role())) ? "model" : "user";
            String text = msg.text().trim();

            // Gemini yêu cầu lượt đầu tiên trong contents bắt buộc là "user"
            if (cleaned.isEmpty() && "model".equals(role)) {
                continue;
            }

            // Nếu tin nhắn liền trước có cùng role thì gộp lại để tránh lỗi 400 do 2 lượt cùng role liên tiếp
            if (!cleaned.isEmpty() && cleaned.get(cleaned.size() - 1).role().equals(role)) {
                GeminiMessage prev = cleaned.get(cleaned.size() - 1);
                cleaned.set(cleaned.size() - 1, new GeminiMessage(role, prev.text() + "\n" + text));
            } else {
                cleaned.add(new GeminiMessage(role, text));
            }
        }

        List<Map<String, Object>> contents = new ArrayList<>(cleaned.size());
        for (GeminiMessage msg : cleaned) {
            contents.add(Map.of(
                    "role", msg.role(),
                    "parts", List.of(Map.of("text", msg.text()))
            ));
        }
        return contents;
    }

    private String normalizePrimaryGeminiUrl(String url) {
        if (url == null || url.isBlank()) {
            return geminiAiConfig.buildModelApiUrl(geminiAiConfig.getModel());
        }
        return url.trim();
    }

    private String normalizeFallbackGeminiUrl(String url) {
        return url == null ? "" : url.trim();
    }

    /**
     * Bóc tách nội dung text từ JSON phản hồi của Google Gemini Flash
     */
    private String extractTextFromResponse(String responseJson) {
        try {
            JsonNode root = objectMapper.readTree(responseJson);
            JsonNode candidates = root.path("candidates");
            if (candidates.isArray() && !candidates.isEmpty()) {
                JsonNode parts = candidates.get(0).path("content").path("parts");
                if (parts.isArray() && !parts.isEmpty()) {
                    StringBuilder fullText = new StringBuilder();
                    for (JsonNode part : parts) {
                        if (part.has("text")) {
                            fullText.append(part.get("text").asText(""));
                        }
                    }
                    return fullText.toString();
                }
            }
        } catch (Exception ex) {
            log.error("Không thể phân tích cú pháp JSON phản hồi từ Gemini: {}", ex.getMessage());
        }
        return "";
    }
}
