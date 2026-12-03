package com.web.ap_sports.service.common.geocoding.impl;

import com.web.ap_sports.service.common.geocoding.GeoCoordinate;
import com.web.ap_sports.service.common.geocoding.GeocodingProvider;
import com.web.ap_sports.service.common.geocoding.VietnamProvinceMergeRegistry;
import com.web.ap_sports.service.common.geocoding.VietnameseGeocodingQueryBuilder;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * Provider định vị tọa độ GPS sử dụng Vietmap Maps API v4 (chỉ chạy ở Backend).
 * Hỗ trợ song song cả địa giới hành chính cũ 3 cấp (data_old) lẫn mới 2 cấp (boundaries)
 * qua tham số display_type=5 và kiểm tra chéo phạm vi Tỉnh GHN để chống gian lận phí vận chuyển.
 */
@Component
@Slf4j
public class VietmapGeocodingProvider implements GeocodingProvider {

    private static final Pattern APIKEY_LOG_MASK = Pattern.compile("(?i)(apikey=)[^&\\s]+");

    public enum ResolutionStatus {
        MATCHED,
        PROVINCE_MISMATCH,
        NOT_FOUND
    }

    public record DetailedGeoResult(
            ResolutionStatus status,
            GeoCoordinate coordinate,
            String detectedProvince
    ) {
    }

    @Value("${app.geocoding.vietmap.enabled:false}")
    private boolean enabled;

    @Value("${app.geocoding.vietmap.api-key:}")
    private String apiKey;

    @Value("${app.geocoding.vietmap.base-url:https://maps.vietmap.vn}")
    private String baseUrl;

    private final RestTemplate restTemplate;

    @Autowired
    public VietmapGeocodingProvider() {
        this.restTemplate = createDefaultRestTemplate();
    }

    // Constructor phục vụ Unit Test inject RestTemplate mock và cấu hình trực tiếp
    public VietmapGeocodingProvider(RestTemplate restTemplate, boolean enabled, String apiKey, String baseUrl) {
        this.restTemplate = restTemplate;
        this.enabled = enabled;
        this.apiKey = apiKey;
        this.baseUrl = baseUrl;
    }

    private static RestTemplate createDefaultRestTemplate() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(3500);
        factory.setReadTimeout(4000);
        return new RestTemplate(factory);
    }

    @Override
    public Optional<GeoCoordinate> geocode(String address) {
        String expectedProvince = VietnamProvinceMergeRegistry.extractExpectedProvinceFromAddress(address);
        return geocode(address, expectedProvince);
    }

    @Override
    public Optional<GeoCoordinate> geocode(String address, String expectedProvince) {
        DetailedGeoResult result = resolveDetailed(address, expectedProvince);
        if (result.status() == ResolutionStatus.MATCHED && result.coordinate() != null) {
            return Optional.of(result.coordinate());
        }
        return Optional.empty();
    }

    /**
     * Phân giải tọa độ GPS qua Vietmap search/v4 -> place/v4 kèm trạng thái khớp Tỉnh/Thành phố.
     * Nếu truy vấn gốc trả kết quả hoàn toàn nằm ở Tỉnh khác, trả về PROVINCE_MISMATCH để chặn sai lệch phí ship.
     */
    public DetailedGeoResult resolveDetailed(String address, String expectedProvince) {
        if (!isEnabled() || !StringUtils.hasText(address)) {
            return new DetailedGeoResult(ResolutionStatus.NOT_FOUND, null, null);
        }

        String effectiveExpectedProvince = StringUtils.hasText(expectedProvince)
                ? expectedProvince
                : VietnamProvinceMergeRegistry.extractExpectedProvinceFromAddress(address);

        List<String> searchQueries = VietnameseGeocodingQueryBuilder.buildSearchQueries(address);
        for (int idx = 0; idx < searchQueries.size(); idx++) {
            String query = searchQueries.get(idx);
            try {
                List<Map<String, Object>> candidates = callSearchV4(query);
                if (candidates.isEmpty()) {
                    continue;
                }

                String mismatchedProvinceFound = null;
                for (Map<String, Object> candidate : candidates) {
                    String newProvince = extractProvinceFromNode(candidate);
                    Map<String, Object> dataOld = asMap(candidate.get("data_old"));
                    String oldProvince = dataOld != null ? extractProvinceFromNode(dataOld) : null;

                    if (!VietnamProvinceMergeRegistry.isCandidateCompatible(
                            effectiveExpectedProvince, oldProvince, newProvince)) {
                        if (mismatchedProvinceFound == null) {
                            mismatchedProvinceFound = StringUtils.hasText(oldProvince) ? oldProvince : newProvince;
                        }
                        continue;
                    }

                    String refId = asString(candidate.get("ref_id"));
                    if (!StringUtils.hasText(refId)) {
                        continue;
                    }

                    Optional<GeoCoordinate> coordOpt = callPlaceV4(refId);
                    if (coordOpt.isPresent()) {
                        GeoCoordinate coord = coordOpt.get();
                        log.info("[Vietmap] ✅ Geocode thành công: '{}' -> lat={}, lng={}",
                                query, coord.latitude(), coord.longitude());
                        return new DetailedGeoResult(ResolutionStatus.MATCHED, coord,
                                StringUtils.hasText(oldProvince) ? oldProvince : newProvince);
                    }
                }

                // Ở truy vấn đầy đủ đầu tiên, nếu Vietmap tìm thấy nhưng toàn bộ ứng viên nằm ở Tỉnh khác
                // thì báo lệch tỉnh ngay để chặn tình trạng chọn GHN gần nhưng gõ địa chỉ tỉnh xa
                if (idx == 0 && mismatchedProvinceFound != null && StringUtils.hasText(effectiveExpectedProvince)) {
                    log.warn("[Vietmap] ⚠️ Phát hiện địa chỉ '{}' thuộc '{}', không khớp Tỉnh GHN '{}'",
                            query, mismatchedProvinceFound, effectiveExpectedProvince);
                    return new DetailedGeoResult(ResolutionStatus.PROVINCE_MISMATCH, null, mismatchedProvinceFound);
                }
            } catch (Exception e) {
                log.warn("[Vietmap] Thử truy vấn '{}' thất bại: {}", query, sanitizeError(e.getMessage()));
            }
        }

        return new DetailedGeoResult(ResolutionStatus.NOT_FOUND, null, null);
    }

    /**
     * Reverse Geocoding từ tọa độ GPS sang cấu trúc địa danh tương thích 3 cấp GHN qua Vietmap reverse/v4.
     */
    @SuppressWarnings("unchecked")
    public Optional<Map<String, Object>> reverseGeocode(double lat, double lon) {
        if (!isEnabled()) {
            return Optional.empty();
        }
        try {
            URI uri = UriComponentsBuilder.fromHttpUrl(normalizedBaseUrl() + "/api/reverse/v4")
                    .queryParam("apikey", apiKey.trim())
                    .queryParam("lat", lat)
                    .queryParam("lng", lon)
                    .queryParam("display_type", 5)
                    .build()
                    .encode()
                    .toUri();

            ResponseEntity<List> response = restTemplate.exchange(uri, HttpMethod.GET, new HttpEntity<>(jsonHeaders()), List.class);
            if (!response.getStatusCode().is2xxSuccessful() || response.getBody() == null || response.getBody().isEmpty()) {
                return Optional.empty();
            }

            Map<String, Object> first = asMap(response.getBody().get(0));
            if (first == null) {
                return Optional.empty();
            }

            Map<String, Object> dataOld = asMap(first.get("data_old"));
            Map<String, Object> sourceNode = dataOld != null ? dataOld : first;

            String display = asString(sourceNode.get("display"));
            String name = asString(sourceNode.get("name"));
            String province = extractBoundaryByType(sourceNode, 0);
            String district = extractBoundaryByType(sourceNode, 1);
            String ward = extractBoundaryByType(sourceNode, 2);

            Map<String, Object> addressObj = new HashMap<>();
            addressObj.put("state", province != null ? province : "");
            addressObj.put("district", district != null ? district : "");
            addressObj.put("ward", ward != null ? ward : "");
            if (StringUtils.hasText(name)) {
                addressObj.put("road", name);
            }

            Map<String, Object> result = new HashMap<>();
            result.put("display_name", StringUtils.hasText(display) ? display : asString(first.get("display")));
            result.put("address", addressObj);
            return Optional.of(result);
        } catch (Exception e) {
            log.warn("[Vietmap] Reverse geocode thất bại: {}", sanitizeError(e.getMessage()));
            return Optional.empty();
        }
    }

    @SuppressWarnings({"rawtypes", "unchecked"})
    private List<Map<String, Object>> callSearchV4(String query) {
        URI uri = UriComponentsBuilder.fromHttpUrl(normalizedBaseUrl() + "/api/search/v4")
                .queryParam("apikey", apiKey.trim())
                .queryParam("text", query)
                .queryParam("display_type", 5)
                .build()
                .encode()
                .toUri();

        ResponseEntity<List> response = restTemplate.exchange(uri, HttpMethod.GET, new HttpEntity<>(jsonHeaders()), List.class);
        if (!response.getStatusCode().is2xxSuccessful() || response.getBody() == null) {
            return List.of();
        }
        return (List<Map<String, Object>>) response.getBody();
    }

    @SuppressWarnings("rawtypes")
    private Optional<GeoCoordinate> callPlaceV4(String refId) {
        URI uri = UriComponentsBuilder.fromHttpUrl(normalizedBaseUrl() + "/api/place/v4")
                .queryParam("apikey", apiKey.trim())
                .queryParam("refid", refId)
                .build()
                .encode()
                .toUri();

        ResponseEntity<Map> response = restTemplate.exchange(uri, HttpMethod.GET, new HttpEntity<>(jsonHeaders()), Map.class);
        if (!response.getStatusCode().is2xxSuccessful() || response.getBody() == null) {
            return Optional.empty();
        }

        Object latObj = response.getBody().get("lat");
        Object lngObj = response.getBody().get("lng");
        if (latObj == null || lngObj == null) {
            return Optional.empty();
        }

        double lat = Double.parseDouble(latObj.toString());
        double lng = Double.parseDouble(lngObj.toString());
        if (!isValidVietnamCoordinate(lat, lng)) {
            log.warn("[Vietmap] Bỏ qua tọa độ ngoài lãnh thổ Việt Nam: lat={}, lng={}", lat, lng);
            return Optional.empty();
        }
        return Optional.of(new GeoCoordinate(lat, lng));
    }

    public static boolean isValidVietnamCoordinate(double lat, double lng) {
        return !Double.isNaN(lat) && !Double.isNaN(lng)
                && lat >= 8.0 && lat <= 23.8
                && lng >= 102.0 && lng <= 110.0;
    }

    private String extractProvinceFromNode(Map<String, Object> node) {
        String fromBoundary = extractBoundaryByType(node, 0);
        if (StringUtils.hasText(fromBoundary)) {
            return fromBoundary;
        }
        return asString(node.get("city"));
    }

    private String extractBoundaryByType(Map<String, Object> node, int expectedType) {
        Object boundariesObj = node.get("boundaries");
        if (!(boundariesObj instanceof List<?> boundaries)) {
            return null;
        }
        for (Object item : boundaries) {
            Map<String, Object> map = asMap(item);
            if (map == null) {
                continue;
            }
            Object typeObj = map.get("type");
            if (typeObj instanceof Number num && num.intValue() == expectedType) {
                String fullName = asString(map.get("full_name"));
                return StringUtils.hasText(fullName) ? fullName : asString(map.get("name"));
            }
        }
        return null;
    }

    private HttpHeaders jsonHeaders() {
        HttpHeaders headers = new HttpHeaders();
        headers.setAccept(List.of(MediaType.APPLICATION_JSON));
        return headers;
    }

    private String normalizedBaseUrl() {
        String raw = StringUtils.hasText(baseUrl) ? baseUrl.trim() : "https://maps.vietmap.vn";
        return raw.endsWith("/") ? raw.substring(0, raw.length() - 1) : raw;
    }

    private String sanitizeError(String msg) {
        if (msg == null) {
            return "";
        }
        return APIKEY_LOG_MASK.matcher(msg).replaceAll("$1***");
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> asMap(Object obj) {
        if (obj instanceof Map<?, ?> map) {
            return (Map<String, Object>) map;
        }
        return null;
    }

    private String asString(Object obj) {
        return obj != null ? obj.toString().trim() : null;
    }

    @Override
    public String getProviderName() {
        return "Vietmap";
    }

    @Override
    public boolean isEnabled() {
        return enabled && StringUtils.hasText(apiKey);
    }
}
