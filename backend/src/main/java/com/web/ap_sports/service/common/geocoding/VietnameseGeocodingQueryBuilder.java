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
            "^(?:(?:số(?:\\s*nhà)?|lô|ki[- ]?ốt|kiot|gian(?:\\s+hàng)?|căn(?:\\s+hộ)?|phòng|tầng|block|tòa)\\s*(?:số\\s*)?(?:[a-zA-Z]{0,3}\\d+[a-zA-Z0-9/\\-]*(?:\\s*[-]\\s*[a-zA-Z]{0,3}\\d+[a-zA-Z0-9]*)?|[a-zA-Z]\\d*)|\\d+[a-zA-Z]{0,3}(?:[/\\-]\\d+[a-zA-Z]{0,3})*)$",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
    );

    private static final Pattern LEADING_HOUSE_PREFIX = Pattern.compile(
            "^(?:(?:số\\s*nhà|số)\\s+(?!\\d+\\s+tháng\\b)\\d+[a-zA-Z]{0,3}(?:[/\\-]\\d+[a-zA-Z]{0,3})*(?:\\s*[-,]?\\s*)?|(?:lô|ki[- ]?ốt|kiot|gian(?:\\s+hàng)?|căn(?:\\s+hộ)?|phòng|tầng|block|tòa)\\s+(?:số\\s+)?(?:[a-zA-Z]{0,3}\\d+[a-zA-Z0-9/\\-]*|[a-zA-Z]\\b)(?:\\s*[-,]?\\s*|\\s+)|(?!\\d+\\s+tháng\\b)\\d+[a-zA-Z]{0,3}(?:[/\\-]\\d+[a-zA-Z]{0,3})*(?:\\s*[-,]?\\s*))",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
    );

    private static final Pattern NATIONAL_HIGHWAY_FULL = Pattern.compile(
            "\\b(?:quốc\\s*lộ|quoc\\s*lo)\\s*(\\d+[a-zA-Z]?)\\b",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
    );

    private static final Pattern PROVINCIAL_ROAD_FULL = Pattern.compile(
            "\\b(?:tỉnh\\s*lộ|tinh\\s*lo)\\s*(\\d+[a-zA-Z]?)\\b",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
    );

    private static final Pattern NATIONAL_HIGHWAY_ABBR = Pattern.compile(
            "\\bQL\\s*(\\d+[a-zA-Z]?)\\b",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
    );

    private static final Pattern PROVINCIAL_ROAD_ABBR = Pattern.compile(
            "\\bTL\\s*(\\d+[a-zA-Z]?)\\b",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
    );

    private static final Pattern KCN_ABBR_PREFIX = Pattern.compile(
            "^(?:kcn|k\\.c\\.n)\\s+",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
    );

    private static final Pattern CCN_ABBR_PREFIX = Pattern.compile(
            "^(?:ccn|c\\.c\\.n)\\s+",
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
        List<String> subWardTokens = new ArrayList<>();
        String wardToken = null;
        List<String> cityProvinceTokens = new ArrayList<>();

        for (int i = 0; i < rawParts.length; i++) {
            String token = rawParts[i].trim();
            if (token.isEmpty()) {
                continue;
            }

            if (SUB_WARD_TOKEN.matcher(token).matches()) {
                subWardTokens.add(token);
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
                // Bỏ qua token chỉ chứa số nhà / mã lô / phòng / kiot (VD: "561B", "12/4", "Lô B3")
                continue;
            }

            // Token cuối cùng (khi có từ 2 phần trở lên) luôn là Tên Tỉnh/Thành phố (VD: "Trà Vinh", "Hồ Chí Minh")
            if (i == rawParts.length - 1 && rawParts.length >= 2) {
                cityProvinceTokens.add(token);
                continue;
            }

            // Nếu là chuỗi gộp "561B Phan Đình Phùng", "Lô B3 Khu công nghiệp Hòa Phú" hoặc "561B Hẻm 305 Phan Đình Phùng"
            String strippedStreet = LEADING_HOUSE_PREFIX.matcher(token).replaceFirst("").trim();
            if (SUB_WARD_TOKEN.matcher(strippedStreet).matches()) {
                subWardTokens.add(strippedStreet);
                String afterAlley = ALLEY_WITH_CODE_PREFIX.matcher(strippedStreet).replaceFirst("").trim();
                if (!afterAlley.isEmpty() && !SUB_WARD_TOKEN.matcher(afterAlley).matches()) {
                    streetTokens.add(afterAlley);
                }
                continue;
            }
            if (!strippedStreet.isEmpty() && !HOUSE_ONLY_TOKEN.matcher(strippedStreet).matches()) {
                streetTokens.add(strippedStreet);
            }
        }

        String provinceOrCityTail = deduplicateCityProvinceTail(cityProvinceTokens);
        String primaryProvince = extractPrimaryProvince(cityProvinceTokens);

        // Mở rộng danh sách địa danh/tuyến đường (bao gồm mở rộng viết tắt KCN/CCN nếu có)
        List<String> effectiveStreets = expandStreetVariants(streetTokens);

        // Nếu có nhiều thành phần (VD: "Công ty ABC, Đường số 2, KCN Hòa Phú"), thử chuỗi ghép sạch trước
        if (effectiveStreets.size() >= 2 && wardToken != null && !provinceOrCityTail.isEmpty()) {
            String joinedStreets = String.join(", ", streetTokens);
            queries.add(joinedStreets + ", " + wardToken + ", " + provinceOrCityTail);
            if (!primaryProvince.isEmpty()) {
                queries.add(joinedStreets + ", " + wardToken + ", " + primaryProvince);
            }
        }

        // Tầng 1.5 -> Tầng 4: Ưu tiên từng tên đường / KCN cụ thể với các mức hành chính (2 cấp -> 3 cấp -> quận/tỉnh -> tỉnh)
        for (String streetCandidate : effectiveStreets) {
            // Tầng 1.5: Biến thể 2 cấp (bỏ Quận/Huyện cũ) cho bản đồ hành chính mới
            if (wardToken != null && !primaryProvince.isEmpty()) {
                queries.add(streetCandidate + ", " + wardToken + ", " + primaryProvince);
            }
            // Tầng 2: Tên đường/địa điểm + Phường/Xã + Thành phố/Quận + Tỉnh
            if (wardToken != null && !provinceOrCityTail.isEmpty()) {
                queries.add(streetCandidate + ", " + wardToken + ", " + provinceOrCityTail);
            }
            // Tầng 3: Tên đường/địa điểm + Thành phố/Quận + Tỉnh
            if (!provinceOrCityTail.isEmpty()) {
                queries.add(streetCandidate + ", " + provinceOrCityTail);
            }
            // Tầng 4: Tên đường/địa điểm + Tỉnh + biến thể "Đường ..." (không thêm "Đường " cho KCN/CCN/Chợ/Cầu/Quốc lộ...)
            if (!primaryProvince.isEmpty()) {
                queries.add(streetCandidate + ", " + primaryProvince);
                String lower = streetCandidate.toLowerCase();
                boolean looksLikeFacilityOrRoadPrefix = lower.startsWith("đường ") || lower.startsWith("duong ")
                        || lower.startsWith("khu ") || lower.startsWith("cụm ") || lower.startsWith("kcn ")
                        || lower.startsWith("quốc lộ") || lower.startsWith("tỉnh lộ") || lower.startsWith("đại lộ");
                if (!looksLikeFacilityOrRoadPrefix) {
                    queries.add("Đường " + streetCandidate + ", " + primaryProvince);
                }
            }
        }

        // Tầng 4.5: Nếu tên đường/địa điểm không tìm ra, ưu tiên định vị theo Ấp/Thôn/Khóm trước khi rơi về tâm Xã/Phường
        for (String subWard : subWardTokens) {
            String lowerSub = subWard.toLowerCase();
            if (lowerSub.startsWith("hẻm ") || lowerSub.startsWith("ngõ ")
                    || lowerSub.startsWith("ngách ") || lowerSub.startsWith("kiệt ")) {
                continue;
            }
            if (wardToken != null && !provinceOrCityTail.isEmpty()) {
                queries.add(subWard + ", " + wardToken + ", " + provinceOrCityTail);
            }
            if (wardToken != null && !primaryProvince.isEmpty()) {
                queries.add(subWard + ", " + wardToken + ", " + primaryProvince);
            }
        }

        // Tầng 5: Fallback theo Phường/Xã + Thành phố/Tỉnh (chỉ dùng khi đường/KCN/ấp đều không có trên bản đồ)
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

    /**
     * Trích xuất danh sách các từ khóa địa danh / tuyến đường cốt lõi (đã bỏ số nhà, mã lô, hẻm/ấp và hành chính cấp xã/huyện/tỉnh).
     */
    public static List<String> extractPrimaryPlaceTokens(String rawAddress) {
        if (rawAddress == null || rawAddress.isBlank()) {
            return List.of();
        }
        String withoutCountry = rawAddress.trim()
                .replaceAll("(?i),?\\s*(Việt\\s*Nam|Vietnam)\\s*$", "")
                .trim();
        String[] rawParts = withoutCountry.split(",");
        List<String> places = new ArrayList<>();
        for (int i = 0; i < rawParts.length; i++) {
            String token = rawParts[i].trim();
            if (token.isEmpty() || SUB_WARD_TOKEN.matcher(token).matches()
                    || ADMIN_WARD_TOKEN.matcher(token).matches()
                    || ADMIN_DISTRICT_OR_PROVINCE_TOKEN.matcher(token).matches()
                    || HOUSE_ONLY_TOKEN.matcher(token).matches()) {
                continue;
            }
            if (i == rawParts.length - 1 && rawParts.length >= 2) {
                continue;
            }
            String stripped = LEADING_HOUSE_PREFIX.matcher(token).replaceFirst("").trim();
            if (!stripped.isEmpty() && !SUB_WARD_TOKEN.matcher(stripped).matches()
                    && !HOUSE_ONLY_TOKEN.matcher(stripped).matches()) {
                places.add(stripped);
            }
        }
        return expandStreetVariants(places);
    }

    /**
     * Xây dựng tối đa 3 truy vấn trọng tâm dành riêng cho Vietmap Search v4 nhằm giảm miss do chữ "Ấp/Thôn/Khóm",
     * chuẩn hóa "Quốc lộ 1A" -> "QL1A", sau đó lùi dần về tuyến đường và tâm Xã/Phường trong chính Vietmap:
     * - Bước 1: Đầy đủ (đã làm sạch Ấp/Thôn/Khóm/Việt Nam + chuẩn hóa QL/TL): VD "12KA/1 QL1A, Xã Hòa Phú, Huyện Long Hồ, Vĩnh Long"
     * - Bước 2: Bỏ số nhà/mã lô, giữ tên đường/KCN + Xã + Huyện + Tỉnh: VD "QL1A, Xã Hòa Phú, Huyện Long Hồ, Vĩnh Long"
     * - Bước 3: Chỉ giữ Xã/Phường + Huyện/Quận + Tỉnh (lấy tâm hành chính từ Vietmap nếu đường chưa có): VD "Xã Hòa Phú, Huyện Long Hồ, Vĩnh Long"
     */
    public static List<String> buildVietmap3StepQueries(String rawAddress) {
        if (rawAddress == null || rawAddress.isBlank()) {
            return List.of();
        }

        String normalizedRaw = rawAddress.trim()
                .replaceAll("(?i)^Bưu cục GHN[\\s\\-–]+", "")
                .replaceAll("(?i)^GHN[\\s\\-–]+", "")
                .replaceAll("\\s+", " ")
                .trim();

        String withoutCountry = normalizedRaw
                .replaceAll("(?i),?\\s*(Việt\\s*Nam|Vietnam)\\s*$", "")
                .trim();

        String[] rawParts = withoutCountry.split(",");
        List<String> fullDetailTokensWithoutNoise = new ArrayList<>();
        List<String> streetOnlyTokens = new ArrayList<>();
        String wardToken = null;
        List<String> cityProvinceTokens = new ArrayList<>();

        for (int i = 0; i < rawParts.length; i++) {
            String token = rawParts[i].trim();
            if (token.isEmpty()) {
                continue;
            }
            if (SUB_WARD_TOKEN.matcher(token).matches()) {
                // Nếu viết gộp "Hẻm 305 đường Phan Đình Phùng", giữ phần tên đường phía sau cho Bước 2
                String streetAfterAlley = ALLEY_WITH_CODE_PREFIX.matcher(token).replaceFirst("").trim();
                if (!streetAfterAlley.isEmpty() && !SUB_WARD_TOKEN.matcher(streetAfterAlley).matches()
                        && !HOUSE_ONLY_TOKEN.matcher(streetAfterAlley).matches()) {
                    String normStreet = normalizeHighwayAbbreviations(streetAfterAlley);
                    fullDetailTokensWithoutNoise.add(normStreet);
                    streetOnlyTokens.add(normStreet);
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
            if (i == rawParts.length - 1 && rawParts.length >= 2) {
                cityProvinceTokens.add(token);
                continue;
            }

            String normalizedDetailToken = normalizeHighwayAbbreviations(token);
            fullDetailTokensWithoutNoise.add(normalizedDetailToken);

            if (!HOUSE_ONLY_TOKEN.matcher(token).matches()) {
                String stripped = LEADING_HOUSE_PREFIX.matcher(normalizedDetailToken).replaceFirst("").trim();
                if (SUB_WARD_TOKEN.matcher(stripped).matches()) {
                    String afterAlley = ALLEY_WITH_CODE_PREFIX.matcher(stripped).replaceFirst("").trim();
                    if (!afterAlley.isEmpty() && !SUB_WARD_TOKEN.matcher(afterAlley).matches()) {
                        streetOnlyTokens.add(afterAlley);
                    }
                } else if (!stripped.isEmpty() && !HOUSE_ONLY_TOKEN.matcher(stripped).matches()) {
                    streetOnlyTokens.add(stripped);
                }
            }
        }

        String adminTail = buildAdminTail(wardToken, cityProvinceTokens);
        Set<String> vietmapQueries = new LinkedHashSet<>();

        // Bước 1: Đầy đủ chi tiết (đã bỏ Ấp/Thôn/Khóm & Việt Nam, chuẩn hóa Quốc lộ -> QL)
        if (!fullDetailTokensWithoutNoise.isEmpty()) {
            String step1Detail = String.join(", ", fullDetailTokensWithoutNoise);
            vietmapQueries.add(adminTail.isEmpty() ? step1Detail : step1Detail + ", " + adminTail);
        } else if (!withoutCountry.isEmpty()) {
            vietmapQueries.add(normalizeHighwayAbbreviations(withoutCountry));
        }

        // Bước 2: Bỏ số nhà/mã lô, giữ tên đường/KCN + Xã + Huyện + Tỉnh
        if (!streetOnlyTokens.isEmpty() && !adminTail.isEmpty()) {
            String step2Street = String.join(", ", streetOnlyTokens);
            vietmapQueries.add(step2Street + ", " + adminTail);
        }

        // Bước 3: Fallback hành chính trong chính Vietmap (Xã + Huyện + Tỉnh)
        if (!adminTail.isEmpty()) {
            vietmapQueries.add(adminTail);
        }

        // Bảo toàn tối đa 3 truy vấn chuẩn cho Vietmap Search v4
        List<String> result = new ArrayList<>(vietmapQueries);
        return result.size() > 3 ? result.subList(0, 3) : result;
    }

    private static String buildAdminTail(String wardToken, List<String> cityProvinceTokens) {
        List<String> parts = new ArrayList<>();
        if (wardToken != null && !wardToken.isBlank()) {
            parts.add(wardToken);
        }
        String tail = deduplicateCityProvinceTail(cityProvinceTokens);
        if (!tail.isEmpty()) {
            parts.add(tail);
        }
        return String.join(", ", parts);
    }

    public static String normalizeHighwayAbbreviations(String input) {
        if (input == null || input.isBlank()) {
            return "";
        }
        String out = NATIONAL_HIGHWAY_FULL.matcher(input).replaceAll("QL$1");
        out = PROVINCIAL_ROAD_FULL.matcher(out).replaceAll("TL$1");
        out = KCN_ABBR_PREFIX.matcher(out).replaceAll("Khu công nghiệp ");
        out = CCN_ABBR_PREFIX.matcher(out).replaceAll("Cụm công nghiệp ");
        return out.replaceAll("\\s+", " ").trim();
    }

    private static List<String> expandStreetVariants(List<String> rawStreets) {
        Set<String> result = new LinkedHashSet<>();
        for (String s : rawStreets) {
            result.add(s);
            String abbr = NATIONAL_HIGHWAY_FULL.matcher(s).replaceAll("QL$1");
            abbr = PROVINCIAL_ROAD_FULL.matcher(abbr).replaceAll("TL$1");
            if (!abbr.equals(s)) {
                result.add(abbr);
            }
            String expandedRoad = NATIONAL_HIGHWAY_ABBR.matcher(s).replaceAll("Quốc lộ $1");
            expandedRoad = PROVINCIAL_ROAD_ABBR.matcher(expandedRoad).replaceAll("Tỉnh lộ $1");
            if (!expandedRoad.equals(s)) {
                result.add(expandedRoad);
            }
            if (KCN_ABBR_PREFIX.matcher(s).find()) {
                result.add(KCN_ABBR_PREFIX.matcher(s).replaceFirst("Khu công nghiệp ").trim());
            }
            if (CCN_ABBR_PREFIX.matcher(s).find()) {
                result.add(CCN_ABBR_PREFIX.matcher(s).replaceFirst("Cụm công nghiệp ").trim());
            }
        }
        return new ArrayList<>(result);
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
