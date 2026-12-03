package com.web.ap_sports.service.common.geocoding;

import java.text.Normalizer;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Bảng ánh xạ đối chiếu 63 tỉnh/thành phố cũ (trước sáp nhập - hệ GHN 3 cấp)
 * với 34 tỉnh/thành phố mới theo Nghị quyết 202/2025/QH15 (hệ Vietmap v4).
 *
 * Mục đích:
 * - Cho phép giữ nguyên 3 cấp GHN (vd: Tỉnh Trà Vinh) để tính cước vận chuyển chính xác,
 *   trong khi vẫn công nhận tọa độ Vietmap trả về theo tỉnh mới sau sáp nhập (vd: Tỉnh Vĩnh Long).
 * - Ngăn chặn gian lận ("chơi khâm" phí ship) khi khách chọn Tỉnh GHN gần cửa hàng nhưng gõ địa chỉ ở Tỉnh khác hoàn toàn.
 */
public final class VietnamProvinceMergeRegistry {

    private static final Pattern DIACRITICS_PATTERN = Pattern.compile("\\p{InCombiningDiacriticalMarks}+");
    private static final Pattern PREFIX_PATTERN = Pattern.compile(
            "^(?:tinh|thanh\\s+pho|tp\\.?|tx\\.?)\\s+",
            Pattern.CASE_INSENSITIVE
    );

    private static final Map<String, String> PROVINCE_TO_CLUSTER = new HashMap<>();

    static {
        // 23 cụm tỉnh/thành phố sáp nhập theo Nghị quyết 202/2025/QH15
        registerCluster("CLUSTER_TUYEN_QUANG", "tuyen quang", "ha giang");
        registerCluster("CLUSTER_LAO_CAI", "lao cai", "yen bai");
        registerCluster("CLUSTER_THAI_NGUYEN", "thai nguyen", "bac kan");
        registerCluster("CLUSTER_PHU_THO", "phu tho", "vinh phuc", "hoa binh");
        registerCluster("CLUSTER_BAC_NINH", "bac ninh", "bac giang");
        registerCluster("CLUSTER_HUNG_YEN", "hung yen", "thai binh");
        registerCluster("CLUSTER_HAI_PHONG", "hai phong", "hai duong");
        registerCluster("CLUSTER_NINH_BINH", "ninh binh", "ha nam", "nam dinh");
        registerCluster("CLUSTER_QUANG_TRI", "quang tri", "quang binh");
        registerCluster("CLUSTER_DA_NANG", "da nang", "quang nam");
        registerCluster("CLUSTER_QUANG_NGAI", "quang ngai", "kon tum");
        registerCluster("CLUSTER_GIA_LAI", "gia lai", "binh dinh");
        registerCluster("CLUSTER_DAK_LAK", "dak lak", "dac lac", "phu yen");
        registerCluster("CLUSTER_KHANH_HOA", "khanh hoa", "ninh thuan");
        registerCluster("CLUSTER_LAM_DONG", "lam dong", "dak nong", "dac nong", "binh thuan");
        registerCluster("CLUSTER_HO_CHI_MINH", "ho chi minh", "hcm", "tphcm", "sai gon", "binh duong", "ba ria vung tau", "ba ria");
        registerCluster("CLUSTER_DONG_NAI", "dong nai", "binh phuoc");
        registerCluster("CLUSTER_TAY_NINH", "tay ninh", "long an");
        registerCluster("CLUSTER_DONG_THAP", "dong thap", "tien giang");
        registerCluster("CLUSTER_VINH_LONG", "vinh long", "ben tre", "tra vinh");
        registerCluster("CLUSTER_CAN_THO", "can tho", "hau giang", "soc trang");
        registerCluster("CLUSTER_AN_GIANG", "an giang", "kien giang");
        registerCluster("CLUSTER_CA_MAU", "ca mau", "bac lieu");

        // 11 tỉnh/thành phố giữ nguyên
        registerSingle("ha noi", "ha noi");
        registerSingle("hue", "hue", "thua thien hue");
        registerSingle("cao bang", "cao bang");
        registerSingle("dien bien", "dien bien");
        registerSingle("lai chau", "lai chau");
        registerSingle("lang son", "lang son");
        registerSingle("son la", "son la");
        registerSingle("quang ninh", "quang ninh");
        registerSingle("thanh hoa", "thanh hoa");
        registerSingle("nghe an", "nghe an");
        registerSingle("ha tinh", "ha tinh");
    }

    private VietnamProvinceMergeRegistry() {
    }

    private static void registerCluster(String clusterId, String... provinceNames) {
        for (String name : provinceNames) {
            PROVINCE_TO_CLUSTER.put(normalizeProvinceKey(name), clusterId);
        }
    }

    private static void registerSingle(String canonicalName, String... aliases) {
        String clusterId = "SINGLE_" + canonicalName.toUpperCase(Locale.ROOT).replace(' ', '_');
        for (String alias : aliases) {
            PROVINCE_TO_CLUSTER.put(normalizeProvinceKey(alias), clusterId);
        }
    }

    /**
     * Chuẩn hóa tên tỉnh/thành phố về dạng không dấu, bỏ tiền tố hành chính (Tỉnh, Thành phố, TP.).
     */
    public static String normalizeProvinceKey(String rawProvince) {
        if (rawProvince == null || rawProvince.isBlank()) {
            return "";
        }
        String noAccent = Normalizer.normalize(rawProvince, Normalizer.Form.NFD);
        noAccent = DIACRITICS_PATTERN.matcher(noAccent).replaceAll("")
                .replace('đ', 'd')
                .replace('Đ', 'D')
                .toLowerCase(Locale.ROOT)
                .replace('-', ' ')
                .replaceAll("\\s+", " ")
                .trim();

        String stripped = PREFIX_PATTERN.matcher(noAccent).replaceFirst("").trim();
        if ("tphcm".equals(stripped) || "tp hcm".equals(stripped) || "hcm".equals(stripped)) {
            return "ho chi minh";
        }
        return stripped;
    }

    /**
     * Kiểm tra hai tên tỉnh có cùng đơn vị hành chính hoặc cùng cụm tỉnh sáp nhập hợp lệ hay không.
     */
    public static boolean isSameProvinceScope(String expectedProvince, String candidateProvince) {
        String expectedKey = normalizeProvinceKey(expectedProvince);
        String candidateKey = normalizeProvinceKey(candidateProvince);
        if (expectedKey.isEmpty() || candidateKey.isEmpty()) {
            return false;
        }
        if (expectedKey.equals(candidateKey)) {
            return true;
        }
        String expectedCluster = PROVINCE_TO_CLUSTER.get(expectedKey);
        String candidateCluster = PROVINCE_TO_CLUSTER.get(candidateKey);
        return expectedCluster != null && expectedCluster.equals(candidateCluster);
    }

    /**
     * Kiểm tra kết quả Vietmap (có cả tên tỉnh cũ trong data_old và tên tỉnh mới ở boundaries)
     * có nằm trong phạm vi Tỉnh GHN khách đã chọn hay không.
     */
    public static boolean isCandidateCompatible(
            String expectedProvince,
            String candidateOldProvince,
            String candidateNewProvince
    ) {
        if (expectedProvince == null || expectedProvince.isBlank()) {
            return true;
        }
        boolean hasOld = candidateOldProvince != null && !candidateOldProvince.isBlank();
        boolean hasNew = candidateNewProvince != null && !candidateNewProvince.isBlank();
        if (!hasOld && !hasNew) {
            return true;
        }
        if (hasOld && isSameProvinceScope(expectedProvince, candidateOldProvince)) {
            return true;
        }
        return hasNew && isSameProvinceScope(expectedProvince, candidateNewProvince);
    }

    /**
     * Trích xuất tên Tỉnh/Thành phố mục tiêu từ cuối chuỗi địa chỉ đầy đủ (bỏ hậu tố Việt Nam).
     */
    public static String extractExpectedProvinceFromAddress(String rawAddress) {
        if (rawAddress == null || rawAddress.isBlank()) {
            return "";
        }
        String withoutCountry = rawAddress.trim()
                .replaceAll("(?i),?\\s*(Việt\\s*Nam|Vietnam)\\s*$", "")
                .trim();
        List<String> parts = List.of(withoutCountry.split(","));
        for (int i = parts.size() - 1; i >= 0; i--) {
            String candidate = parts.get(i).trim();
            String normalized = normalizeProvinceKey(candidate);
            if (!normalized.isEmpty() && PROVINCE_TO_CLUSTER.containsKey(normalized)) {
                return candidate;
            }
        }
        return "";
    }
}
