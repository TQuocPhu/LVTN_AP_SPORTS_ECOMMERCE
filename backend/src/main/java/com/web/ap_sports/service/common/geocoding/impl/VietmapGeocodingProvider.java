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
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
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

        List<String> searchQueries = VietnameseGeocodingQueryBuilder.buildVietmap3StepQueries(address);
        List<String> expectedPlaceTokens = VietnameseGeocodingQueryBuilder.extractPrimaryPlaceTokens(address)
                .stream()
                .map(VietmapGeocodingProvider::normalizeFolded)
                .filter(StringUtils::hasText)
                .toList();

        DetailedGeoResult deferredFallback = null;

        for (int idx = 0; idx < searchQueries.size(); idx++) {
            String query = searchQueries.get(idx);
            boolean isFinalStep = (idx == searchQueries.size() - 1);
            try {
                List<Map<String, Object>> candidates = callSearchV4(query);
                if (candidates.isEmpty()) {
                    continue;
                }

                String mismatchedProvinceFound = null;
                List<ScoredCandidate> compatibleCandidates = new ArrayList<>();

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

                    int score = scoreCandidateByPlaceTokens(candidate, dataOld, expectedPlaceTokens);
                    String resolvedProvince = StringUtils.hasText(oldProvince) ? oldProvince : newProvince;
                    compatibleCandidates.add(new ScoredCandidate(refId, resolvedProvince, score));
                }

                // Ưu tiên ứng viên khớp đúng tên đường / KCN / địa điểm trước ứng viên chỉ khớp tâm Xã/Phường
                compatibleCandidates.sort(Comparator.comparingInt(ScoredCandidate::score).reversed());

                for (ScoredCandidate sc : compatibleCandidates) {
                    Optional<PlaceResolution> placeOpt = callPlaceV4(sc.refId(), effectiveExpectedProvince, expectedPlaceTokens);
                    if (placeOpt.isEmpty()) {
                        continue;
                    }
                    PlaceResolution place = placeOpt.get();
                    if (place.provinceMismatch()) {
                        if (mismatchedProvinceFound == null) {
                            mismatchedProvinceFound = place.resolvedProvince();
                        }
                        continue;
                    }

                    // Kiểm tra độ chính xác thực tế từ /api/place/v4?display_type=5 (chặn tâm xã APPROXIMATE ở bước 1 & 2)
                    boolean isLowPrecision = place.approximateAdminOnly()
                            || (!expectedPlaceTokens.isEmpty() && sc.score() == 0 && !place.hasDetailedMetadata());

                    if (!expectedPlaceTokens.isEmpty() && isLowPrecision && !isFinalStep) {
                        log.info("[Vietmap] ⚠️ Bước {} ('{}') chỉ trả về tọa độ tâm hành chính (APPROXIMATE), thử bước kế tiếp theo tên đường...",
                                idx + 1, query);
                        if (deferredFallback == null) {
                            String fallbackProv = StringUtils.hasText(place.resolvedProvince())
                                    ? place.resolvedProvince() : sc.resolvedProvince();
                            deferredFallback = new DetailedGeoResult(
                                    ResolutionStatus.MATCHED,
                                    place.coordinate(),
                                    fallbackProv
                            );
                        }
                        break;
                    }

                    String finalProvince = StringUtils.hasText(place.resolvedProvince())
                            ? place.resolvedProvince() : sc.resolvedProvince();
                    log.info("[Vietmap] ✅ Geocode thành công tại bước {}: '{}' (score={}, approx={}) -> lat={}, lng={}",
                            idx + 1, query, sc.score(), place.approximateAdminOnly(),
                            place.coordinate().latitude(), place.coordinate().longitude());
                    return new DetailedGeoResult(ResolutionStatus.MATCHED, place.coordinate(), finalProvince);
                }

                // Ở truy vấn đầu tiên, nếu Vietmap tìm thấy nhưng toàn bộ ứng viên nằm ở Tỉnh khác
                // thì báo lệch tỉnh ngay để chặn tình trạng chọn GHN gần nhưng gõ địa chỉ tỉnh xa
                if (idx == 0 && mismatchedProvinceFound != null && StringUtils.hasText(effectiveExpectedProvince)
                        && compatibleCandidates.isEmpty() && deferredFallback == null) {
                    log.warn("[Vietmap] ⚠️ Phát hiện địa chỉ '{}' thuộc '{}', không khớp Tỉnh GHN '{}'",
                            query, mismatchedProvinceFound, effectiveExpectedProvince);
                    return new DetailedGeoResult(ResolutionStatus.PROVINCE_MISMATCH, null, mismatchedProvinceFound);
                }
            } catch (Exception e) {
                log.warn("[Vietmap] Thử truy vấn '{}' thất bại: {}", query, sanitizeError(e.getMessage()));
            }
        }

        if (deferredFallback != null) {
            log.info("[Vietmap] ℹ️ Không có kết quả đường/số nhà cụ thể, dùng tọa độ hành chính Vietmap: lat={}, lng={}",
                    deferredFallback.coordinate().latitude(), deferredFallback.coordinate().longitude());
            return deferredFallback;
        }

        return new DetailedGeoResult(ResolutionStatus.NOT_FOUND, null, null);
    }

    private record ScoredCandidate(String refId, String resolvedProvince, int score) {
    }

    private record PlaceResolution(
            GeoCoordinate coordinate,
            String resolvedProvince,
            boolean provinceMismatch,
            boolean approximateAdminOnly,
            boolean hasDetailedMetadata
    ) {
    }

    private int scoreCandidateByPlaceTokens(
            Map<String, Object> candidate,
            Map<String, Object> dataOld,
            List<String> expectedPlaceTokens
    ) {
        if (expectedPlaceTokens.isEmpty()) {
            return 1;
        }
        String candidateText = normalizeFolded(
                String.join(" ",
                        safeText(candidate.get("name")),
                        safeText(candidate.get("display")),
                        dataOld != null ? safeText(dataOld.get("name")) : "",
                        dataOld != null ? safeText(dataOld.get("display")) : ""
                )
        );
        int bestScore = 0;
        for (String placeToken : expectedPlaceTokens) {
            String strippedRoadPrefix = placeToken.replaceFirst("^(?:duong|pho)\\s+", "").trim();
            if (candidateText.contains(placeToken)
                    || (!strippedRoadPrefix.isEmpty() && candidateText.contains(strippedRoadPrefix))) {
                bestScore += 100 + placeToken.length();
            }
        }
        return bestScore;
    }

    private static String safeText(Object obj) {
        return obj != null ? obj.toString() : "";
    }

    private static String normalizeFolded(String input) {
        if (input == null || input.isBlank()) {
            return "";
        }
        String nfd = Normalizer.normalize(input, Normalizer.Form.NFD);
        return nfd.replaceAll("\\p{InCombiningDiacriticalMarks}+", "")
                .replace('đ', 'd')
                .replace('Đ', 'D')
                .toLowerCase(Locale.ROOT)
                .replaceAll("\\s+", " ")
                .trim();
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

    @SuppressWarnings({"rawtypes", "unchecked"})
    private Optional<PlaceResolution> callPlaceV4(
            String refId,
            String expectedProvince,
            List<String> expectedPlaceTokens
    ) {
        URI uri = UriComponentsBuilder.fromHttpUrl(normalizedBaseUrl() + "/api/place/v4")
                .queryParam("apikey", apiKey.trim())
                .queryParam("refid", refId)
                .queryParam("display_type", 5)
                .build()
                .encode()
                .toUri();

        ResponseEntity<Map> response = restTemplate.exchange(uri, HttpMethod.GET, new HttpEntity<>(jsonHeaders()), Map.class);
        if (!response.getStatusCode().is2xxSuccessful() || response.getBody() == null) {
            return Optional.empty();
        }

        Map<String, Object> body = (Map<String, Object>) response.getBody();
        Object latObj = body.get("lat");
        Object lngObj = body.get("lng");
        if (latObj == null || lngObj == null) {
            return Optional.empty();
        }

        double lat = Double.parseDouble(latObj.toString());
        double lng = Double.parseDouble(lngObj.toString());
        if (!isValidVietnamCoordinate(lat, lng)) {
            log.warn("[Vietmap] Bỏ qua tọa độ ngoài lãnh thổ Việt Nam: lat={}, lng={}", lat, lng);
            return Optional.empty();
        }

        Map<String, Object> dataOld = asMap(body.get("data_old"));
        Map<String, Object> dataNew = asMap(body.get("data_new"));

        String newProvince = extractProvinceFromNode(body);
        if (!StringUtils.hasText(newProvince) && dataNew != null) {
            newProvince = extractProvinceFromNode(dataNew);
        }
        String oldProvince = dataOld != null ? extractProvinceFromNode(dataOld) : null;

        if ((StringUtils.hasText(oldProvince) || StringUtils.hasText(newProvince))
                && !VietnamProvinceMergeRegistry.isCandidateCompatible(expectedProvince, oldProvince, newProvince)) {
            String mismatched = StringUtils.hasText(oldProvince) ? oldProvince : newProvince;
            return Optional.of(new PlaceResolution(new GeoCoordinate(lat, lng), mismatched, true, true, true));
        }

        String name = firstNonBlank(asString(body.get("name")), dataOld != null ? asString(dataOld.get("name")) : null);
        String addressLine = firstNonBlank(asString(body.get("address")), dataOld != null ? asString(dataOld.get("address")) : null);
        String display = firstNonBlank(asString(body.get("display")), dataOld != null ? asString(dataOld.get("display")) : null);
        boolean hasDetailedMetadata = StringUtils.hasText(name) || StringUtils.hasText(addressLine) || StringUtils.hasText(display);

        boolean approximateAdminOnly = hasDetailedMetadata
                && isPlaceAdministrativeOnly(name, addressLine, display, expectedPlaceTokens);

        String resolvedProvince = StringUtils.hasText(oldProvince) ? oldProvince : newProvince;
        return Optional.of(new PlaceResolution(
                new GeoCoordinate(lat, lng),
                resolvedProvince,
                false,
                approximateAdminOnly,
                hasDetailedMetadata
        ));
    }

    /**
     * Kiểm tra kết quả /api/place/v4?display_type=5 có phải chỉ là tâm hành chính cấp Phường/Xã/Quận/Tỉnh
     * (không chứa số nhà, tên đường, tuyến QL/TL hay địa điểm POI) khi địa chỉ gốc có yêu cầu cụ thể.
     */
    private boolean isPlaceAdministrativeOnly(
            String name,
            String addressLine,
            String display,
            List<String> expectedPlaceTokens
    ) {
        if (expectedPlaceTokens == null || expectedPlaceTokens.isEmpty()) {
            return false;
        }
        String normalizedFull = normalizeFolded(
                String.join(" ", safeText(name), safeText(addressLine), safeText(display))
        );

        // Nếu metadata khớp được ít nhất một địa danh/tên đường kỳ vọng (VD: "ql1a", "khu cong nghiep hoa phu", "phan dinh phung") -> Chính xác
        for (String placeToken : expectedPlaceTokens) {
            String strippedRoad = placeToken.replaceFirst("^(?:duong|pho)\\s+", "").trim();
            if (normalizedFull.contains(placeToken)
                    || (!strippedRoad.isEmpty() && normalizedFull.contains(strippedRoad))) {
                return false;
            }
        }

        // Nếu name/address chỉ bắt đầu bằng đơn vị hành chính (Xã/Phường/Thị trấn/Quận/Huyện/Tỉnh)
        // hoặc không có dấu hiệu số nhà/đường/KCN/POI -> coi là APPROXIMATE (tâm hành chính)
        String primaryName = normalizeFolded(StringUtils.hasText(name) ? name : addressLine);
        if (primaryName.matches("^(?:phuong|xa|thi tran|quan|huyen|thi xa|thanh pho|tinh)\\b.*")) {
            return true;
        }
        boolean hasStreetOrPoiIndicator = primaryName.matches(".*\\b(?:duong|pho|quoc lo|tinh lo|dai lo|ql\\d+|tl\\d+|hem|ngo|kcn|khu cong nghiep|cum cong nghiep|cong ty|nha may)\\b.*")
                || primaryName.matches(".*\\d+.*");
        return !hasStreetOrPoiIndicator;
    }

    private String firstNonBlank(String a, String b) {
        return StringUtils.hasText(a) ? a : b;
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
