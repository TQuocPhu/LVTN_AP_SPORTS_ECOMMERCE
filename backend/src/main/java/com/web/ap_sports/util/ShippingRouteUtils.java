package com.web.ap_sports.util;

import com.web.ap_sports.entity.ShippingAddress;

import java.text.Normalizer;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Tiện ích chuẩn hóa và đối chiếu tuyến Tỉnh/Thành phố khi điều phối tài xế giao hàng (GHN_SHIPPER).
 * Đảm bảo một tài xế chỉ ghép thêm đơn đang đi giao khi cùng Tỉnh/Thành phố, chặn việc giao chéo 2 tỉnh cùng lúc.
 */
public final class ShippingRouteUtils {

    private static final Pattern DIACRITICS_PATTERN = Pattern.compile("\\p{InCombiningDiacriticalMarks}+");

    private ShippingRouteUtils() {
    }

    /**
     * Trích xuất tên Tỉnh/Thành phố dễ đọc từ địa chỉ giao hàng.
     */
    public static String resolveProvinceLabel(ShippingAddress address) {
        if (address == null || address.getCity() == null || address.getCity().isBlank()) {
            return "Chưa rõ khu vực";
        }
        return address.getCity().trim();
    }

    /**
     * Chuẩn hóa tên Tỉnh/Thành phố về dạng chữ thường không dấu, loại bỏ tiền tố "TP.", "Thành phố", "Tỉnh".
     */
    public static String normalizeProvinceName(String rawCity) {
        if (rawCity == null || rawCity.isBlank()) {
            return "";
        }
        String withoutAccents = Normalizer.normalize(rawCity.trim(), Normalizer.Form.NFD);
        withoutAccents = DIACRITICS_PATTERN.matcher(withoutAccents).replaceAll("");
        String normalized = withoutAccents
                .replace('đ', 'd')
                .replace('Đ', 'd')
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9\\s]", " ")
                .replaceAll("\\s+", " ")
                .trim();

        // Loại bỏ tiền tố hành chính phổ biến để so sánh chính xác ("TP. Cần Thơ" == "Cần Thơ")
        normalized = normalized
                .replaceFirst("^(thanh pho|tinh|tp)\\s+", "")
                .trim();

        if ("ho chi minh".equals(normalized) || "hcm".equals(normalized)) {
            return "ho chi minh";
        }
        return normalized;
    }

    /**
     * Kiểm tra hai địa chỉ giao hàng có nằm trong cùng một Tỉnh/Thành phố hay không.
     * Ưu tiên đối chiếu `provinceId` nếu cả hai đều có, ngược lại so sánh tên `city` đã chuẩn hóa.
     */
    public static boolean isSameProvince(ShippingAddress first, ShippingAddress second) {
        if (first == null || second == null) {
            return false;
        }
        if (first.getProvinceId() != null && second.getProvinceId() != null) {
            return first.getProvinceId().equals(second.getProvinceId());
        }
        String cityA = normalizeProvinceName(first.getCity());
        String cityB = normalizeProvinceName(second.getCity());
        return !cityA.isEmpty() && cityA.equals(cityB);
    }
}
