package com.web.ap_sports.dto.request.admin;

import jakarta.validation.constraints.NotEmpty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

/**
 * Yêu cầu Shipper xác nhận xuất bến đi giao đồng loạt các đơn hàng đã được bàn giao (shipped) cùng tuyến Tỉnh/Thành phố.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class BatchStartDeliveryRequest {

    @NotEmpty(message = "Vui lòng chọn ít nhất 1 đơn hàng để bắt đầu đi giao!")
    private List<Long> orderIds;

    private String note;
}
