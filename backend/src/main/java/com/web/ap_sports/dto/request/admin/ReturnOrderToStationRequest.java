package com.web.ap_sports.dto.request.admin;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Yêu cầu báo sự cố dọc đường và bàn giao đơn hàng đang 'shipping' quay về trạm ('shipped') để điều phối phương tiện/tài xế khác.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ReturnOrderToStationRequest {

    @NotBlank(message = "Vui lòng nhập lý do sự cố khi bàn giao đơn về trạm!")
    @Size(max = 500, message = "Lý do sự cố không được vượt quá 500 ký tự.")
    private String reason;
}
