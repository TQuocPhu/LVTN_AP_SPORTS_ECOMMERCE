package com.web.ap_sports.dto.request.admin;

import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Yêu cầu phân công tài xế giao hàng (GHN_SHIPPER) cho một đơn hàng đang chờ xuất bến (shipped) ở Portal 2.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AssignShipperRequest {

    @NotNull(message = "Vui lòng chọn tài xế giao hàng (GHN_SHIPPER)!")
    private Long shipperId;

    private String note;
}
