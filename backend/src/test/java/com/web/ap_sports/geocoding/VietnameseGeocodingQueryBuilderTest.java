package com.web.ap_sports.geocoding;

import com.web.ap_sports.service.common.geocoding.VietnameseGeocodingQueryBuilder;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class VietnameseGeocodingQueryBuilderTest {

    @Test
    @DisplayName("Chuẩn hóa địa chỉ có số nhà + Khóm về đúng tuyến đường trước khi fallback Phường/Thành phố")
    void buildSearchQueries_TraVinhWithKhom_PrioritizesStreetLevelBeforeCityCentroid() {
        List<String> queries = VietnameseGeocodingQueryBuilder.buildSearchQueries(
                "561B, Phan Đình Phùng, Khóm 3, Phường 6, Thành phố Trà Vinh, Trà Vinh"
        );

        assertFalse(queries.isEmpty());
        assertTrue(queries.contains("Phan Đình Phùng, Phường 6, Thành phố Trà Vinh, Trà Vinh"));
        assertTrue(queries.contains("Phan Đình Phùng, Thành phố Trà Vinh, Trà Vinh"));
        assertTrue(queries.contains("Phan Đình Phùng, Trà Vinh"));

        int streetIdx = queries.indexOf("Phan Đình Phùng, Trà Vinh");
        int cityFallbackIdx = queries.indexOf("Thành phố Trà Vinh, Trà Vinh");
        assertTrue(streetIdx >= 0 && cityFallbackIdx > streetIdx,
                "Truy vấn tên đường phải chạy TRƯỚC truy vấn tâm thành phố để tránh lệch ra trung tâm");
    }

    @Test
    @DisplayName("Bảo toàn tên đường chứa số theo ngày tháng như 3 Tháng 2 hoặc 30 Tháng 4")
    void buildSearchQueries_PreservesMonthStreetName() {
        List<String> queries = VietnameseGeocodingQueryBuilder.buildSearchQueries(
                "123 3 Tháng 2, Phường Hưng Lợi, Quận Ninh Kiều, Thành phố Cần Thơ"
        );

        assertTrue(queries.stream().anyMatch(q -> q.contains("3 Tháng 2")),
                "Không được cắt mất số '3' của tên đường '3 Tháng 2'");
    }

    @Test
    @DisplayName("Giữ lại tên đường phía sau khi khách viết gộp Hẻm + Đường không có dấu phẩy và thêm biến thể 2 cấp")
    void buildSearchQueries_AlleyInlineWithStreet_KeepsStreetFallbackAndTwoTierVariant() {
        List<String> queries = VietnameseGeocodingQueryBuilder.buildSearchQueries(
                "Hẻm 305 đường Phan Đình Phùng, Phường 6, Thành phố Trà Vinh, Tỉnh Trà Vinh"
        );

        assertTrue(queries.contains("Hẻm 305 đường Phan Đình Phùng, Phường 6, Thành phố Trà Vinh, Tỉnh Trà Vinh"));
        assertTrue(queries.contains("đường Phan Đình Phùng, Phường 6, Thành phố Trà Vinh, Tỉnh Trà Vinh"));
        assertTrue(queries.contains("đường Phan Đình Phùng, Phường 6, Trà Vinh"));
    }

    @Test
    @DisplayName("Tước mã Lô B3 để ưu tiên Khu công nghiệp Hòa Phú và ấp Thạnh Hưng trước tâm Xã Hòa Phú")
    void buildSearchQueries_HoaPhuIndustrialPark_PrioritizesKcnAndHamletBeforeWardCentroid() {
        List<String> queries = VietnameseGeocodingQueryBuilder.buildSearchQueries(
                "Lô B3, Khu công nghiệp Hòa Phú, ấp Thạnh Hưng, Xã Hòa Phú, Huyện Long Hồ, Vĩnh Long, Việt Nam"
        );

        assertFalse(queries.contains("Lô B3, Xã Hòa Phú, Vĩnh Long"),
                "Không được xem 'Lô B3' là tên đường chính khiến mất Khu công nghiệp Hòa Phú");
        assertTrue(queries.contains("Khu công nghiệp Hòa Phú, Xã Hòa Phú, Vĩnh Long"));
        assertTrue(queries.contains("Khu công nghiệp Hòa Phú, Xã Hòa Phú, Huyện Long Hồ, Vĩnh Long"));
        assertTrue(queries.contains("ấp Thạnh Hưng, Xã Hòa Phú, Huyện Long Hồ, Vĩnh Long"));

        int kcnIdx = queries.indexOf("Khu công nghiệp Hòa Phú, Xã Hòa Phú, Vĩnh Long");
        int hamletIdx = queries.indexOf("ấp Thạnh Hưng, Xã Hòa Phú, Huyện Long Hồ, Vĩnh Long");
        int wardCentroidIdx = queries.indexOf("Xã Hòa Phú, Huyện Long Hồ, Vĩnh Long");
        assertTrue(kcnIdx >= 0 && hamletIdx > kcnIdx && wardCentroidIdx > hamletIdx,
                "Thứ tự phải là Khu công nghiệp Hòa Phú -> ấp Thạnh Hưng -> tâm Xã Hòa Phú");
    }

    @Test
    @DisplayName("Tạo tối đa 3 bước truy vấn Vietmap sạch nhiễu Ấp và chuẩn hóa Quốc lộ 1A -> QL1A")
    void buildVietmap3StepQueries_NormalizesQl1aAndDropsHamletNoise() {
        List<String> steps = VietnameseGeocodingQueryBuilder.buildVietmap3StepQueries(
                "12KA/1 Quốc lộ 1A, ấp Thạnh Hưng, Xã Hòa Phú, Huyện Long Hồ, Vĩnh Long, Việt Nam"
        );

        assertEquals(List.of(
                "12KA/1 QL1A, Xã Hòa Phú, Huyện Long Hồ, Vĩnh Long",
                "QL1A, Xã Hòa Phú, Huyện Long Hồ, Vĩnh Long",
                "Xã Hòa Phú, Huyện Long Hồ, Vĩnh Long"
        ), steps);
    }
}
