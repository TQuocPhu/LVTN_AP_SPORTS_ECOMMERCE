package com.web.ap_sports.geocoding;

import com.web.ap_sports.service.common.geocoding.impl.VietmapGeocodingProvider;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.web.client.RestTemplate;

import java.net.URI;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class VietmapGeocodingProviderTest {

    @Mock
    private RestTemplate restTemplate;

    @Test
    @DisplayName("Định vị thành công địa chỉ Trà Vinh cũ dù Vietmap trả về tỉnh mới Vĩnh Long nhờ data_old")
    void resolveDetailed_TraVinhMergedIntoVinhLong_MatchesAndReturnsPlaceCoords() {
        VietmapGeocodingProvider provider = new VietmapGeocodingProvider(
                restTemplate, true, "test-secret-key", "https://maps.vietmap.vn"
        );

        Map<String, Object> searchCandidate = Map.of(
                "ref_id", "geocode:ref_561b",
                "display", "305/561c Phan Đình Phùng, Phường Trà Vinh, Tỉnh Vĩnh Long",
                "boundaries", List.of(
                        Map.of("type", 2, "full_name", "Phường Trà Vinh"),
                        Map.of("type", 0, "full_name", "Tỉnh Vĩnh Long")
                ),
                "data_old", Map.of(
                        "boundaries", List.of(
                                Map.of("type", 2, "full_name", "Phường 3"),
                                Map.of("type", 1, "full_name", "Thành phố Trà Vinh"),
                                Map.of("type", 0, "full_name", "Tỉnh Trà Vinh")
                        )
                )
        );

        when(restTemplate.exchange(
                any(URI.class),
                eq(HttpMethod.GET),
                any(HttpEntity.class),
                eq(List.class)
        )).thenReturn(ResponseEntity.ok(List.of(searchCandidate)));

        when(restTemplate.exchange(
                any(URI.class),
                eq(HttpMethod.GET),
                any(HttpEntity.class),
                eq(Map.class)
        )).thenReturn(ResponseEntity.ok(Map.of(
                "lat", 9.9262628,
                "lng", 106.3391062
        )));

        VietmapGeocodingProvider.DetailedGeoResult result = provider.resolveDetailed(
                "561B, hẻm 305, đường Phan Đình Phùng, Phường 6, Thành phố Trà Vinh, Tỉnh Trà Vinh",
                "Tỉnh Trà Vinh"
        );

        assertEquals(VietmapGeocodingProvider.ResolutionStatus.MATCHED, result.status());
        assertNotNull(result.coordinate());
        assertEquals(9.9262628, result.coordinate().latitude(), 1e-6);
        assertEquals(106.3391062, result.coordinate().longitude(), 1e-6);
    }

    @Test
    @DisplayName("Chặn kết quả Vietmap lệch tỉnh khi khách chọn GHN Cần Thơ nhưng gõ địa chỉ TP.HCM")
    void resolveDetailed_CrossProvinceSpoofAttempt_ReturnsProvinceMismatch() {
        VietmapGeocodingProvider provider = new VietmapGeocodingProvider(
                restTemplate, true, "test-secret-key", "https://maps.vietmap.vn"
        );

        Map<String, Object> hcmCandidate = Map.of(
                "ref_id", "geocode:ref_hcm",
                "display", "123 Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh",
                "boundaries", List.of(
                        Map.of("type", 0, "full_name", "Thành phố Hồ Chí Minh")
                ),
                "data_old", Map.of(
                        "boundaries", List.of(
                                Map.of("type", 1, "full_name", "Quận 1"),
                                Map.of("type", 0, "full_name", "Thành phố Hồ Chí Minh")
                        )
                )
        );

        when(restTemplate.exchange(
                any(URI.class),
                eq(HttpMethod.GET),
                any(HttpEntity.class),
                eq(List.class)
        )).thenReturn(ResponseEntity.ok(List.of(hcmCandidate)));

        VietmapGeocodingProvider.DetailedGeoResult result = provider.resolveDetailed(
                "123 Lê Lợi, Quận 1, TP. Hồ Chí Minh, Phường Xuân Khánh, Ninh Kiều, Cần Thơ",
                "Thành phố Cần Thơ"
        );

        assertEquals(VietmapGeocodingProvider.ResolutionStatus.PROVINCE_MISMATCH, result.status());
        assertNull(result.coordinate());
        assertEquals("Thành phố Hồ Chí Minh", result.detectedProvince());
    }

    @Test
    @DisplayName("Reverse geocode Vietmap trích xuất đúng cấu trúc 3 cấp từ data_old để khớp GHN")
    void reverseGeocode_MapsDataOldBoundariesToNominatimCompatibleFormat() {
        VietmapGeocodingProvider provider = new VietmapGeocodingProvider(
                restTemplate, true, "test-secret-key", "https://maps.vietmap.vn"
        );

        Map<String, Object> reverseItem = Map.of(
                "display", "305/561c Phan Đình Phùng, Phường Trà Vinh, Tỉnh Vĩnh Long",
                "name", "305/561c Phan Đình Phùng",
                "data_old", Map.of(
                        "display", "305/561c Phan Đình Phùng, Phường 3, Thành phố Trà Vinh, Tỉnh Trà Vinh",
                        "name", "305/561c Phan Đình Phùng",
                        "boundaries", List.of(
                                Map.of("type", 2, "full_name", "Phường 3"),
                                Map.of("type", 1, "full_name", "Thành phố Trà Vinh"),
                                Map.of("type", 0, "full_name", "Tỉnh Trà Vinh")
                        )
                )
        );

        when(restTemplate.exchange(
                any(URI.class),
                eq(HttpMethod.GET),
                any(HttpEntity.class),
                eq(List.class)
        )).thenReturn(ResponseEntity.ok(List.of(reverseItem)));

        Optional<Map<String, Object>> result = provider.reverseGeocode(9.9262628, 106.3391062);
        assertTrue(result.isPresent());
        assertEquals("305/561c Phan Đình Phùng, Phường 3, Thành phố Trà Vinh, Tỉnh Trà Vinh",
                result.get().get("display_name"));
        @SuppressWarnings("unchecked")
        Map<String, Object> addr = (Map<String, Object>) result.get().get("address");
        assertEquals("Tỉnh Trà Vinh", addr.get("state"));
        assertEquals("Thành phố Trà Vinh", addr.get("district"));
        assertEquals("Phường 3", addr.get("ward"));
    }
}
