package com.web.ap_sports.service.common.geocoding;

import com.web.ap_sports.service.common.geocoding.impl.VietmapGeocodingProvider;
import java.util.Optional;

public interface GeocodingCascadeService {
    Optional<GeoCoordinate> geocode(String rawAddress);

    default Optional<GeoCoordinate> geocode(String rawAddress, String expectedProvince) {
        return geocode(rawAddress);
    }

    default GeoResolveResult resolveWithProvinceGuard(String rawAddress, String expectedProvince) {
        Optional<GeoCoordinate> fallback = geocode(rawAddress);
        return fallback
                .map(coord -> new GeoResolveResult(
                        VietmapGeocodingProvider.ResolutionStatus.MATCHED, coord, "Cascade", expectedProvince))
                .orElseGet(() -> new GeoResolveResult(
                        VietmapGeocodingProvider.ResolutionStatus.NOT_FOUND, null, null, null));
    }
}
