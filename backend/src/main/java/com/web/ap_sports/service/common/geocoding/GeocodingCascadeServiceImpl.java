package com.web.ap_sports.service.common.geocoding;

import com.web.ap_sports.service.common.geocoding.impl.VietmapGeocodingProvider;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

@Service
@Slf4j
public class GeocodingCascadeServiceImpl implements GeocodingCascadeService {

    private final Map<String, GeocodingProvider> providersByName;

    @Value("${app.geocoding.provider-order:nominatim,esri,photon,goong}")
    private String providerOrderConfig;

    public GeocodingCascadeServiceImpl(List<GeocodingProvider> providers) {
        this.providersByName = providers.stream()
                .collect(Collectors.toMap(
                        p -> p.getProviderName().toLowerCase(),
                        p -> p
                ));
    }

    @Override
    public Optional<GeoCoordinate> geocode(String rawAddress) {
        String inferredProvince = VietnamProvinceMergeRegistry.extractExpectedProvinceFromAddress(rawAddress);
        return geocode(rawAddress, inferredProvince);
    }

    @Override
    public Optional<GeoCoordinate> geocode(String rawAddress, String expectedProvince) {
        GeoResolveResult resolved = resolveWithProvinceGuard(rawAddress, expectedProvince);
        return resolved.isMatched() ? Optional.of(resolved.coordinate()) : Optional.empty();
    }

    @Override
    public GeoResolveResult resolveWithProvinceGuard(String rawAddress, String expectedProvince) {
        if (rawAddress == null || rawAddress.isBlank()) {
            log.warn("[Geocode Cascade] Địa chỉ rỗng, bỏ qua.");
            return new GeoResolveResult(VietmapGeocodingProvider.ResolutionStatus.NOT_FOUND, null, null, null);
        }

        String[] order = providerOrderConfig.split(",");
        for (String key : order) {
            GeocodingProvider provider = providersByName.get(key.trim().toLowerCase());
            if (provider == null) {
                log.warn("[Geocode Cascade] Provider '{}' không tồn tại trong config, bỏ qua.", key);
                continue;
            }
            if (!provider.isEnabled()) {
                log.info("[Geocode Cascade] Provider '{}' đang bị tắt (disabled), bỏ qua.", provider.getProviderName());
                continue;
            }
            log.info("[Geocode Cascade] Đang thử provider: {} cho địa chỉ: '{}'", provider.getProviderName(), rawAddress);
            try {
                if (provider instanceof VietmapGeocodingProvider vietmapProvider) {
                    VietmapGeocodingProvider.DetailedGeoResult detail = vietmapProvider.resolveDetailed(rawAddress, expectedProvince);
                    if (detail.status() == VietmapGeocodingProvider.ResolutionStatus.MATCHED && detail.coordinate() != null) {
                        return new GeoResolveResult(
                                VietmapGeocodingProvider.ResolutionStatus.MATCHED,
                                detail.coordinate(),
                                vietmapProvider.getProviderName(),
                                detail.detectedProvince()
                        );
                    }
                    if (detail.status() == VietmapGeocodingProvider.ResolutionStatus.PROVINCE_MISMATCH) {
                        // Dừng ngay khi Vietmap phát hiện địa chỉ chi tiết thuộc Tỉnh khác với Tỉnh GHN
                        return new GeoResolveResult(
                                VietmapGeocodingProvider.ResolutionStatus.PROVINCE_MISMATCH,
                                null,
                                vietmapProvider.getProviderName(),
                                detail.detectedProvince()
                        );
                    }
                    continue;
                }

                Optional<GeoCoordinate> result = provider.geocode(rawAddress, expectedProvince);
                if (result.isPresent()) {
                    log.info("[Geocode Cascade] ✅ Thành công qua {}: lat={}, lng={}",
                            provider.getProviderName(), result.get().latitude(), result.get().longitude());
                    return new GeoResolveResult(
                            VietmapGeocodingProvider.ResolutionStatus.MATCHED,
                            result.get(),
                            provider.getProviderName(),
                            expectedProvince
                    );
                }
                log.warn("[Geocode Cascade] Provider '{}' không tìm thấy kết quả.", provider.getProviderName());
            } catch (Exception e) {
                log.error("[Geocode Cascade] Provider '{}' lỗi: {}", provider.getProviderName(), e.getMessage(), e);
            }
        }

        log.warn("[Geocode Cascade] ❌ Tất cả provider đều thất bại cho địa chỉ: '{}'", rawAddress);
        return new GeoResolveResult(VietmapGeocodingProvider.ResolutionStatus.NOT_FOUND, null, null, null);
    }
}
