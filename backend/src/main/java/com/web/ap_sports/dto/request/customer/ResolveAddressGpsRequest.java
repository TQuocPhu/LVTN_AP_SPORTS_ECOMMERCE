package com.web.ap_sports.dto.request.customer;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Request DTO để định vị GPS chính xác từ 3 cấp GHN + Địa chỉ chi tiết qua Backend (Vietmap / Cascade).
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ResolveAddressGpsRequest {

    @NotBlank(message = "Vui lòng nhập địa chỉ chi tiết (số nhà, hẻm, tên đường)")
    @Size(max = 500, message = "Địa chỉ chi tiết không được vượt quá 500 ký tự")
    private String address;

    @NotBlank(message = "Vui lòng chọn Tỉnh/Thành phố")
    @Size(max = 120, message = "Tên Tỉnh/Thành phố không hợp lệ")
    private String provinceName;

    @NotBlank(message = "Vui lòng chọn Quận/Huyện")
    @Size(max = 120, message = "Tên Quận/Huyện không hợp lệ")
    private String districtName;

    @NotBlank(message = "Vui lòng chọn Phường/Xã")
    @Size(max = 120, message = "Tên Phường/Xã không hợp lệ")
    private String wardName;
}
