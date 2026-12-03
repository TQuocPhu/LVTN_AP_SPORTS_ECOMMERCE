package com.web.ap_sports.geocoding;

import com.web.ap_sports.service.common.geocoding.VietnamProvinceMergeRegistry;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class VietnamProvinceMergeRegistryTest {

    @Test
    @DisplayName("Chấp nhận cặp tỉnh cũ - mới sau sáp nhập theo Nghị quyết 202/2025/QH15")
    void mergedProvincePairs_AreCompatible() {
        assertTrue(VietnamProvinceMergeRegistry.isCandidateCompatible(
                "Tỉnh Trà Vinh", "Tỉnh Trà Vinh", "Tỉnh Vĩnh Long"));
        assertTrue(VietnamProvinceMergeRegistry.isCandidateCompatible(
                "Trà Vinh", null, "Tỉnh Vĩnh Long"));
        assertTrue(VietnamProvinceMergeRegistry.isCandidateCompatible(
                "Thành phố Cần Thơ", "Tỉnh Hậu Giang", "Thành phố Cần Thơ"));
        assertTrue(VietnamProvinceMergeRegistry.isCandidateCompatible(
                "Bà Rịa - Vũng Tàu", null, "Thành phố Hồ Chí Minh"));
        assertTrue(VietnamProvinceMergeRegistry.isCandidateCompatible(
                "Thừa Thiên Huế", null, "Thành phố Huế"));
    }

    @Test
    @DisplayName("Từ chối khi địa chỉ lệch sang tỉnh khác không cùng cụm sáp nhập (chống gian lận phí ship)")
    void differentProvinces_AreRejected() {
        assertFalse(VietnamProvinceMergeRegistry.isCandidateCompatible(
                "Thành phố Cần Thơ", "Thành phố Hồ Chí Minh", "Thành phố Hồ Chí Minh"));
        assertFalse(VietnamProvinceMergeRegistry.isCandidateCompatible(
                "Tỉnh Trà Vinh", "Thành phố Hà Nội", "Thành phố Hà Nội"));
    }

    @Test
    @DisplayName("Trích xuất chính xác Tỉnh/Thành phố từ cuối chuỗi địa chỉ")
    void extractExpectedProvinceFromAddress_WorksForOldAndNewNames() {
        assertEquals("Tỉnh Trà Vinh", VietnamProvinceMergeRegistry.extractExpectedProvinceFromAddress(
                "561B, Hẻm 305, Phan Đình Phùng, Phường 6, TP. Trà Vinh, Tỉnh Trà Vinh, Việt Nam"));
        assertEquals("TP. Hồ Chí Minh", VietnamProvinceMergeRegistry.extractExpectedProvinceFromAddress(
                "123 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh"));
    }
}
