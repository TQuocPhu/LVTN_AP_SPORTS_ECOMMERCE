package com.web.ap_sports.service.common.geocoding;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Tiện ích phân tách và tạo chuỗi truy vấn địa chỉ Việt Nam theo thứ tự giảm dần độ chi tiết:
 * 1. Địa chỉ gốc đầy đủ (số nhà + đường + khóm/ấp + phường + quận/TP + tỉnh).
 * 2. Bỏ số nhà và khóm/ấp/tổ (vì OSM/Nominatim thường không lập chỉ mục khóm/số nhà lẻ),
 *    nhưng GIỮ NGUYÊN tên đường + phường/quận/tỉnh để định vị đúng tuyến đường.
 * 3. Tên đường + Thành phố/Quận + Tỉnh (kèm biến thể có tiền tố "Đường ...").
 * 4. Tên Phường/Xã + Quận/Thành phố + Tỉnh (chỉ fallback khi tên đường không tồn tại trên bản đồ).
 * 5. Quận/Thành phố + Tỉnh.
 */
public final class VietnameseGeocodingQueryBuilder {

    private static final Pattern HOUSE_ONLY_TOKEN = Pattern.compile(
            "^(?:số\\s*)?(?:lô\\s*)?\\d+[a-zA-Z]?(?:[/\\-]\\d+[a-zA-Z]?)*$",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
    );

    private static final Pattern LEADING_HOUSE_PREFIX = Pattern.compile(
            "^(?:số\\s*nhà\\s+|số\\s+|lô\\s+)?(?!\\d+\\s+tháng\\b)\\d+[a-zA-Z]?(?:[/\\-]\\d+[a-zA-Z]?)*(?:\\s*[-,]?\\s*)?",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
    );

    private static final Pattern SUB_WARD_TOKEN = Pattern.compile(
            "^(?:khóm|ấp|thôn|xóm|tổ(?:\\s+dân\\s+phố)?|tdp|khu\\s+phố|kp|đội|tiểu\\s+khu|kdc|khu\\s+dân\\s+cư|hẻm|ngõ|ngách|kiệt)(?=\\s|$).*",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
    );

    private static final Pattern ALLEY_WITH_CODE_PREFIX = Pattern.compile(
            "^(?:hẻm|ngõ|ngách|kiệt)\\s+(?:số\\s+)?[\\da-zA-Z]+(?:[/\\-][\\da-zA-Z]+)*(?:\\s*[-,]?\\s+|\\s+)",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
    );

    private static final Pattern ADMIN_WARD_TOKEN = Pattern.compile(
            "^(?:phường|xã|thị\\s+trấn|p\\.|x\\.|tt\\.)(?=\\s|$).*",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
    );

    private static final Pattern ADMIN_DISTRICT_OR_PROVINCE_TOKEN = Pattern.compile(
            "^(?:quận|huyện|thị\\s+xã|thành\\s+phố|tỉnh|tp\\.?|tx\\.?|q\\.|h\\.)(?=\\s|$).*",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
    );

    private VietnameseGeocodingQueryBuilder() {
    }

    public static List<String> buildSearchQueries(String rawAddress) {
        if (rawAddress == null || rawAddress.isBlank()) {
            return List.of();
        }

        String normalizedRaw = rawAddress.trim()
                .replaceAll("(?i)^Bưu cục GHN[\\s\\-–]+", "")
                .replaceAll("(?i)^GHN[\\s\\-–]+", "")
                .replaceAll("\\s+", " ")
                .trim();

        Set<String> queries = new LinkedHashSet<>();
        queries.add(normalizedRaw);

        // Loại bỏ hậu tố "Việt Nam" để tách các thành phần hành chính sạch sẽ
        String withoutCountry = normalizedRaw
                .replaceAll("(?i),?\\s*(Việt\\s*Nam|Vietnam)\\s*$", "")
                .trim();

        String[] rawParts = withoutCountry.split(",");
        List<String> streetTokens = new ArrayList<>();
        String wardToken = null;
        List<String> cityProvinceTokens = new ArrayList<>();

        for (int i = 0; i < rawParts.length; i++) {
            String token = rawParts[i].trim();
            if (token.isEmpty()) {
                continue;
            }

            if (SUB_WARD_TOKEN.matcher(token).matches()) {
                // Nếu khách viết gộp "Hẻm 305 đường Phan Đình Phùng" (không có dấu phẩy),
                // chỉ tước phần "Hẻm 305" để giữ lại tên đường phía sau cho tầng fallback
                String streetAfterAlley = ALLEY_WITH_CODE_PREFIX.matcher(token).replaceFirst("").trim();
                if (!streetAfterAlley.isEmpty() && !SUB_WARD_TOKEN.matcher(streetAfterAlley).matches()
                        && !HOUSE_ONLY_TOKEN.matcher(streetAfterAlley).matches()) {
                    streetTokens.add(streetAfterAlley);
                }
                continue;
            }
            if (ADMIN_WARD_TOKEN.matcher(token).matches()) {
                if (wardToken == null) {
                    wardToken = token;
                }
                continue;
            }
            if (ADMIN_DISTRICT_OR_PROVINCE_TOKEN.matcher(token).matches()) {
                cityProvinceTokens.add(token);
                continue;
            }
            if (HOUSE_ONLY_TOKEN.matcher(token).matches()) {
                // Bỏ qua token chỉ chứa số nhà (VD: "561B", "12/4")
                continue;
            }

            // Token cuối cùng (khi có từ 2 phần trở lên) luôn là Tên Tỉnh/Thành phố (VD: "Trà Vinh", "Hồ Chí Minh")
            if (i == rawParts.length - 1 && rawParts.length >= 2) {
                cityProvinceTokens.add(token);
                continue;
            }

            // Nếu là chuỗi gộp "561B Phan Đình Phùng" hoặc "561B Hẻm 305 Phan Đình Phùng" thì tước phần đầu để giữ tên đường
            String strippedStreet = LEADING_HOUSE_PREFIX.matcher(token).replaceFirst("").trim();
            if (SUB_WARD_TOKEN.matcher(strippedStreet).matches()) {
                String afterAlley = ALLEY_WITH_CODE_PREFIX.matcher(strippedStreet).replaceFirst("").trim();
                if (!afterAlley.isEmpty() && !SUB_WARD_TOKEN.matcher(afterAlley).matches()) {
                    streetTokens.add(afterAlley);
                }
                continue;
            }
            if (!strippedStreet.isEmpty()) {
                streetTokens.add(strippedStreet);
            }
        }

        String provinceOrCityTail = deduplicateCityProvinceTail(cityProvinceTokens);
        String primaryProvince = extractPrimaryProvince(cityProvinceTokens);
        String streetOnly = streetTokens.isEmpty() ? null : streetTokens.get(0);

        // Tầng 1.5: Nếu chuỗi gốc có cấp Quận/Huyện cũ, tạo thêm biến thể 2 cấp (bỏ Quận/Huyện) cho bản đồ hành chính mới
        if (streetOnly != null && wardToken != null && !primaryProvince.isEmpty()) {
            queries.add(streetOnly + ", " + wardToken + ", " + primaryProvince);
        }

        // Tầng 2: Tên đường + Phường + Thành phố/Tỉnh
        if (streetOnly != null && wardToken != null && !provinceOrCityTail.isEmpty()) {
            queries.add(streetOnly + ", " + wardToken + ", " + provinceOrCityTail);
        }

        // Tầng 3: Tên đường + Thành phố + Tỉnh (rất hiệu quả với OSM/Nominatim vì nhiều đường không gắn metadata Phường)
        if (streetOnly != null && !provinceOrCityTail.isEmpty()) {
            queries.add(streetOnly + ", " + provinceOrCityTail);
        }

        // Tầng 4: Tên đường + Tỉnh + biến thể "Đường <Tên đường>"
        if (streetOnly != null && !primaryProvince.isEmpty()) {
            queries.add(streetOnly + ", " + primaryProvince);
            if (!streetOnly.toLowerCase().startsWith("đường ") && !streetOnly.toLowerCase().startsWith("duong ")) {
                queries.add("Đường " + streetOnly + ", " + primaryProvince);
            }
        }

        // Tầng 5: Fallback theo Phường/Xã + Thành phố/Tỉnh (chỉ dùng khi tên đường không có trong dữ liệu bản đồ)
        if (wardToken != null && !provinceOrCityTail.isEmpty()) {
            queries.add(wardToken + ", " + provinceOrCityTail);
            if (!primaryProvince.isEmpty()) {
                queries.add(wardToken + ", " + primaryProvince);
            }
        }

        // Tầng 6: Fallback cuối cùng theo Thành phố/Quận + Tỉnh
        if (!provinceOrCityTail.isEmpty()) {
            queries.add(provinceOrCityTail);
        }

        return new ArrayList<>(queries);
    }

    private static String deduplicateCityProvinceTail(List<String> cityProvinceTokens) {
        if (cityProvinceTokens.isEmpty()) {
            return "";
        }
        Set<String> cleaned = new LinkedHashSet<>(cityProvinceTokens);
        return String.join(", ", cleaned);
    }

    private static String extractPrimaryProvince(List<String> cityProvinceTokens) {
        if (cityProvinceTokens.isEmpty()) {
            return "";
        }
        String last = cityProvinceTokens.get(cityProvinceTokens.size() - 1);
        return last.replaceFirst("(?i)^(?:tỉnh|thành\\s+phố|tp\\.?)\\s+", "").trim();
    }
}
