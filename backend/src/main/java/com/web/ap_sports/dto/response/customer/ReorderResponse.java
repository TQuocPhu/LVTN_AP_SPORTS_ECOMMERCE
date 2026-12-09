package com.web.ap_sports.dto.response.customer;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.ArrayList;
import java.util.List;

/**
 * DTO phản hồi kết quả thao tác "Mua lại" (Reorder) một đơn hàng cũ vào giỏ hàng hiện tại.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ReorderResponse {

    /**
     * Mã đơn hàng vừa thực hiện mua lại.
     */
    private String orderCode;

    /**
     * Số mặt hàng (sản phẩm/biến thể) đã được thêm mới hoặc cộng dồn thành công vào giỏ hàng.
     */
    private int addedCount;

    /**
     * Danh sách các mặt hàng đã được thêm đầy đủ số lượng vào giỏ hàng (kèm số lượng).
     */
    @Builder.Default
    private List<String> addedItems = new ArrayList<>();

    /**
     * Danh sách tên các mặt hàng bị bỏ qua do ngừng kinh doanh hoặc hết tồn kho.
     */
    @Builder.Default
    private List<String> skippedItems = new ArrayList<>();

    /**
     * Danh sách tên các mặt hàng phải tự động điều chỉnh giảm số lượng do tồn kho thực tế không đủ.
     */
    @Builder.Default
    private List<String> adjustedItems = new ArrayList<>();

    /**
     * Thông báo tổng hợp dễ hiểu để hiển thị trực tiếp cho khách hàng trên giao diện.
     */
    private String message;
}
