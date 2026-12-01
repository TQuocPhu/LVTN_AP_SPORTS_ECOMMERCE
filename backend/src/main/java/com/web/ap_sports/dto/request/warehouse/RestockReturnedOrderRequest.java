package com.web.ap_sports.dto.request.warehouse;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Yêu cầu Thủ kho / Quản trị viên xác nhận kết quả kiểm tra hàng hoàn trả từ đơn 'returned'.
 * - RESTOCKED: Hàng đạt chuẩn bán lại → cộng lại tồn kho + trừ lượt dùng mã khuyến mãi + sinh phiếu nhập kho PNK-TH.
 * - DAMAGED: Hàng hư hỏng/lỗi → KHÔNG cộng lại tồn kho, lưu lý do kiểm kê và đóng hồ sơ hàng hoàn.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RestockReturnedOrderRequest {

    @NotBlank(message = "Vui lòng chọn kết quả kiểm hàng (RESTOCKED hoặc DAMAGED)!")
    private String decision;

    @Size(max = 500, message = "Ghi chú kiểm hàng không được vượt quá 500 ký tự.")
    private String note;
}
