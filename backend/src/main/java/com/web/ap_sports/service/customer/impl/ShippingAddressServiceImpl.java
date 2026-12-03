package com.web.ap_sports.service.customer.impl;

import com.web.ap_sports.dto.request.customer.ResolveAddressGpsRequest;
import com.web.ap_sports.dto.request.customer.ShippingAddressRequest;
import com.web.ap_sports.dto.response.customer.ResolveAddressGpsResponse;
import com.web.ap_sports.dto.response.customer.ShippingAddressResponse;
import com.web.ap_sports.entity.ShippingAddress;
import com.web.ap_sports.entity.User;
import com.web.ap_sports.repository.OrderRepository;
import com.web.ap_sports.repository.ShippingAddressRepository;
import com.web.ap_sports.repository.UserRepository;
import com.web.ap_sports.service.common.geocoding.GeoResolveResult;
import com.web.ap_sports.service.common.geocoding.GeocodingCascadeService;
import com.web.ap_sports.service.common.geocoding.VietnamProvinceMergeRegistry;
import com.web.ap_sports.service.common.geocoding.impl.VietmapGeocodingProvider;
import com.web.ap_sports.service.customer.ShippingAddressService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.stream.Collectors;

/**
 * Triển khai logic nghiệp vụ quản lý Địa chỉ Giao hàng của Khách hàng.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class ShippingAddressServiceImpl implements ShippingAddressService {

    private final ShippingAddressRepository shippingAddressRepository;
    private final UserRepository userRepository;
    private final OrderRepository orderRepository;
    private final GeocodingCascadeService geocodingCascadeService;

    @Override
    @Transactional(readOnly = true)
    public List<ShippingAddressResponse> getAddresses(String email) {
        User user = getUserByEmail(email);
        List<ShippingAddress> list = shippingAddressRepository.findByUserIdOrderByIsDefaultDescCreatedAtDesc(user.getId());
        return list.stream().map(this::mapToResponse).collect(Collectors.toList());
    }

    @Override
    @Transactional
    public ShippingAddressResponse createAddress(String email, ShippingAddressRequest request) {
        User user = getUserByEmail(email);
        validateProvinceConsistency(request.getAddress(), request.getCity());

        Double validLat = sanitizeClientCoord(request.getLatitude(), request.getLongitude(), true);
        Double validLon = sanitizeClientCoord(request.getLatitude(), request.getLongitude(), false);

        long count = shippingAddressRepository.countByUserId(user.getId());
        boolean shouldBeDefault = (count == 0) || (Boolean.TRUE.equals(request.getIsDefault()));

        if (shouldBeDefault && count > 0) {
            shippingAddressRepository.resetDefaultAddressByUserId(user.getId());
        }

        ShippingAddress newAddress = ShippingAddress.builder()
                .user(user)
                .fullName(request.getFullName())
                .phone(request.getPhone())
                .address(request.getAddress())
                .city(request.getCity())
                .provinceId(request.getProvinceId())
                .districtId(request.getDistrictId())
                .wardCode(request.getWardCode())
                .latitude(validLat)
                .longitude(validLon)
                .isDefault(shouldBeDefault)
                .build();

        ShippingAddress saved = shippingAddressRepository.save(newAddress);
        log.info("Tạo địa chỉ giao hàng mới ID: {} cho user ID: {}", saved.getId(), user.getId());

        ensureGeocodedIfMissing(saved);

        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public ShippingAddressResponse updateAddress(String email, Long addressId, ShippingAddressRequest request) {
        User user = getUserByEmail(email);
        ShippingAddress shippingAddress = getAddressByIdAndUser(addressId, user.getId());
        validateProvinceConsistency(request.getAddress(), request.getCity());

        Double validLat = sanitizeClientCoord(request.getLatitude(), request.getLongitude(), true);
        Double validLon = sanitizeClientCoord(request.getLatitude(), request.getLongitude(), false);

        if (Boolean.TRUE.equals(request.getIsDefault()) && !shippingAddress.isDefault()) {
            shippingAddressRepository.resetDefaultAddressByUserId(user.getId());
            shippingAddress.setDefault(true);
        }

        boolean addressTextChanged =
                !safeEquals(shippingAddress.getAddress(), request.getAddress())
                || !safeEquals(shippingAddress.getWardCode(), request.getWardCode())
                || !safeEquals(shippingAddress.getDistrictId(), request.getDistrictId())
                || !safeEquals(shippingAddress.getCity(), request.getCity());

        shippingAddress.setFullName(request.getFullName());
        shippingAddress.setPhone(request.getPhone());
        shippingAddress.setAddress(request.getAddress());
        shippingAddress.setCity(request.getCity());
        if (request.getProvinceId() != null) shippingAddress.setProvinceId(request.getProvinceId());
        if (request.getDistrictId() != null) shippingAddress.setDistrictId(request.getDistrictId());
        if (request.getWardCode() != null) shippingAddress.setWardCode(request.getWardCode());

        if (validLat != null && validLon != null) {
            shippingAddress.setLatitude(validLat);
            shippingAddress.setLongitude(validLon);
        }

        ShippingAddress updated = shippingAddressRepository.save(shippingAddress);
        log.info("Cập nhật địa chỉ giao hàng ID: {} cho user ID: {}", updated.getId(), user.getId());

        if (addressTextChanged && validLat == null && validLon == null) {
            log.info("Địa chỉ ID: {} đã đổi nội dung địa lý → geocode lại tọa độ.", updated.getId());
            updated.setLatitude(null);
            updated.setLongitude(null);
            ensureGeocodedIfMissing(updated);
        } else {
            ensureGeocodedIfMissing(updated);
        }

        return mapToResponse(updated);
    }

    @Override
    @Transactional
    public void deleteAddress(String email, Long addressId) {
        User user = getUserByEmail(email);
        ShippingAddress shippingAddress = getAddressByIdAndUser(addressId, user.getId());

        if (orderRepository.existsByShippingAddressId(addressId)) {
            throw new IllegalArgumentException("Địa chỉ này đã từng được sử dụng để đặt hàng nên không thể xóa.");
        }

        boolean wasDefault = shippingAddress.isDefault();
        shippingAddressRepository.delete(shippingAddress);
        log.info("Xóa địa chỉ giao hàng ID: {} thành công.", addressId);

        // Nếu xóa địa chỉ mặc định, tự động gán địa chỉ còn lại sớm nhất làm mặc định
        if (wasDefault) {
            List<ShippingAddress> remaining = shippingAddressRepository.findByUserIdOrderByIsDefaultDescCreatedAtDesc(user.getId());
            if (!remaining.isEmpty()) {
                ShippingAddress first = remaining.get(0);
                first.setDefault(true);
                shippingAddressRepository.save(first);
            }
        }
    }

    @Override
    @Transactional
    public ShippingAddressResponse setDefaultAddress(String email, Long addressId) {
        User user = getUserByEmail(email);
        ShippingAddress shippingAddress = getAddressByIdAndUser(addressId, user.getId());

        if (!shippingAddress.isDefault()) {
            shippingAddressRepository.resetDefaultAddressByUserId(user.getId());
            shippingAddress.setDefault(true);
            shippingAddressRepository.save(shippingAddress);
            log.info("Đặt địa chỉ ID: {} làm mặc định cho user ID: {}", addressId, user.getId());
        }

        return mapToResponse(shippingAddress);
    }

    @Override
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public void ensureGeocodedIfMissing(ShippingAddress address) {
        boolean hasValidCoords = address.getLatitude() != null && address.getLatitude() != 0.0
                && address.getLongitude() != null && address.getLongitude() != 0.0;

        if (hasValidCoords) {
            return;
        }

        String fullAddressString = buildFullAddressString(address);
        log.info("[ShippingAddress Geocode] Địa chỉ ID: {} chưa có tọa độ, tiến hành geocode: '{}'",
                address.getId(), fullAddressString);

        var coordOpt = geocodingCascadeService.geocode(fullAddressString);
        if (coordOpt.isEmpty() && address.getCity() != null && !address.getCity().isBlank()) {
            String adminFallback = address.getCity() + ", Việt Nam";
            log.info("[ShippingAddress Geocode] Fallback theo khu vực GHN cho địa chỉ ID: {}: '{}'",
                    address.getId(), adminFallback);
            coordOpt = geocodingCascadeService.geocode(adminFallback);
        }

        coordOpt.ifPresentOrElse(
            coord -> {
                address.setLatitude(coord.latitude());
                address.setLongitude(coord.longitude());
                shippingAddressRepository.save(address);
                log.info("[ShippingAddress Geocode] ✅ Địa chỉ ID: {} đã có tọa độ: lat={}, lng={}",
                        address.getId(), coord.latitude(), coord.longitude());
            },
            () -> log.warn("[ShippingAddress Geocode] ❌ Không geocode được địa chỉ ID: {} — cần xử lý thủ công.",
                    address.getId())
        );
    }

    @Override
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public ResolveAddressGpsResponse resolveAddressGps(ResolveAddressGpsRequest request) {
        String detailProvince = VietnamProvinceMergeRegistry.extractExpectedProvinceFromAddress(request.getAddress());
        if (!detailProvince.isBlank()
                && !VietnamProvinceMergeRegistry.isSameProvinceScope(request.getProvinceName(), detailProvince)) {
            return ResolveAddressGpsResponse.builder()
                    .matched(false)
                    .provinceMatched(false)
                    .detectedProvince(detailProvince)
                    .message("Địa chỉ chi tiết bạn nhập đang thuộc '" + detailProvince
                            + "', không khớp với Tỉnh/Thành phố GHN '" + request.getProvinceName() + "' đã chọn.")
                    .build();
        }

        String fullAddress = String.join(", ",
                request.getAddress().trim(),
                request.getWardName().trim(),
                request.getDistrictName().trim(),
                request.getProvinceName().trim(),
                "Việt Nam");

        GeoResolveResult resolved = geocodingCascadeService.resolveWithProvinceGuard(fullAddress, request.getProvinceName());
        if (resolved.isMatched()) {
            return ResolveAddressGpsResponse.builder()
                    .latitude(resolved.coordinate().latitude())
                    .longitude(resolved.coordinate().longitude())
                    .provider(resolved.providerName())
                    .matched(true)
                    .provinceMatched(true)
                    .detectedProvince(resolved.detectedProvince())
                    .message("Đã định vị GPS chính xác từ địa chỉ.")
                    .build();
        }

        if (resolved.isProvinceMismatch()) {
            return ResolveAddressGpsResponse.builder()
                    .matched(false)
                    .provinceMatched(false)
                    .detectedProvince(resolved.detectedProvince())
                    .message("Địa chỉ chi tiết bạn nhập thuộc '" + resolved.detectedProvince()
                            + "', không khớp với Tỉnh/Thành phố GHN '" + request.getProvinceName() + "'.")
                    .build();
        }

        // Fallback an toàn trong nội bộ Quận/Phường GHN đã chọn khi số nhà/hẻm quá sâu chưa có trên bản đồ
        String adminOnlyAddress = String.join(", ",
                request.getWardName().trim(),
                request.getDistrictName().trim(),
                request.getProvinceName().trim(),
                "Việt Nam");
        GeoResolveResult adminFallback = geocodingCascadeService.resolveWithProvinceGuard(adminOnlyAddress, request.getProvinceName());
        if (adminFallback.isMatched()) {
            return ResolveAddressGpsResponse.builder()
                    .latitude(adminFallback.coordinate().latitude())
                    .longitude(adminFallback.coordinate().longitude())
                    .provider(adminFallback.providerName())
                    .matched(true)
                    .provinceMatched(true)
                    .detectedProvince(adminFallback.detectedProvince())
                    .message("Đã định vị theo khu vực Phường/Quận đã chọn.")
                    .build();
        }

        return ResolveAddressGpsResponse.builder()
                .matched(false)
                .provinceMatched(true)
                .message("Tạm thời chưa xác định được tọa độ GPS tự động, hệ thống sẽ thử lại khi lưu.")
                .build();
    }

    /**
     * Ngăn gian lận phí ship khi người dùng chọn Tỉnh GHN gần cửa hàng
     * nhưng cố tình gõ tên một Tỉnh/Thành phố khác hoàn toàn trong ô Địa chỉ chi tiết.
     */
    private void validateProvinceConsistency(String detailAddress, String cityString) {
        String detailProvince = VietnamProvinceMergeRegistry.extractExpectedProvinceFromAddress(detailAddress);
        String ghnProvince = VietnamProvinceMergeRegistry.extractExpectedProvinceFromAddress(cityString);
        if (!detailProvince.isBlank() && !ghnProvince.isBlank()
                && !VietnamProvinceMergeRegistry.isSameProvinceScope(ghnProvince, detailProvince)) {
            throw new IllegalArgumentException(
                    "Địa chỉ chi tiết bạn nhập thuộc '" + detailProvince
                            + "', không khớp với Tỉnh/Thành phố GHN ('" + ghnProvince + "') đã chọn."
            );
        }
    }

    private Double sanitizeClientCoord(Double lat, Double lon, boolean returnLat) {
        if (lat == null || lon == null || !VietmapGeocodingProvider.isValidVietnamCoordinate(lat, lon)) {
            return null;
        }
        return returnLat ? lat : lon;
    }

    private String buildFullAddressString(ShippingAddress address) {
        StringBuilder sb = new StringBuilder();
        if (address.getAddress() != null && !address.getAddress().isBlank()) {
            sb.append(address.getAddress());
        }
        if (address.getCity() != null && !address.getCity().isBlank()) {
            if (sb.length() > 0) sb.append(", ");
            sb.append(address.getCity());
        }
        sb.append(", Việt Nam");
        return sb.toString();
    }

    private boolean safeEquals(Object a, Object b) {
        if (a == null) return b == null;
        return a.equals(b);
    }

    private User getUserByEmail(String email) {
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy thông tin tài khoản người dùng."));
    }

    private ShippingAddress getAddressByIdAndUser(Long addressId, Long userId) {
        return shippingAddressRepository.findByIdAndUserId(addressId, userId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy địa chỉ giao hàng yêu cầu."));
    }

    private ShippingAddressResponse mapToResponse(ShippingAddress entity) {
        return ShippingAddressResponse.builder()
                .id(entity.getId())
                .fullName(entity.getFullName())
                .phone(entity.getPhone())
                .address(entity.getAddress())
                .city(entity.getCity())
                .provinceId(entity.getProvinceId())
                .districtId(entity.getDistrictId())
                .wardCode(entity.getWardCode())
                .latitude(entity.getLatitude())
                .longitude(entity.getLongitude())
                .isDefault(entity.isDefault())
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }
}
