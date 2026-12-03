package com.web.ap_sports.service.common.geocoding;

import com.web.ap_sports.service.common.geocoding.impl.VietmapGeocodingProvider;

/**
 * Kết quả phân giải tọa độ GPS kèm trạng thái kiểm tra khớp phạm vi Tỉnh/Thành phố GHN.
 */
public record GeoResolveResult(
        VietmapGeocodingProvider.ResolutionStatus status,
        GeoCoordinate coordinate,
        String providerName,
        String detectedProvince
) {
    public boolean isMatched() {
        return status == VietmapGeocodingProvider.ResolutionStatus.MATCHED && coordinate != null;
    }

    public boolean isProvinceMismatch() {
        return status == VietmapGeocodingProvider.ResolutionStatus.PROVINCE_MISMATCH;
    }
}
