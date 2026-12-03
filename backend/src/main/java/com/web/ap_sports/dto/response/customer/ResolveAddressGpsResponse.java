package com.web.ap_sports.dto.response.customer;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Response DTO trả về tọa độ GPS đã được xác thực phạm vi Tỉnh GHN (không lộ API Key).
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ResolveAddressGpsResponse {

    private Double latitude;
    private Double longitude;
    private String provider;
    private boolean matched;
    private boolean provinceMatched;
    private String detectedProvince;
    private String message;
}
