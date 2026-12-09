package com.web.ap_sports.dto.response.report;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

/**
 * DTO tổng hợp số liệu trên TOÀN BỘ tập đơn hàng khớp bộ lọc drill-down (không phụ thuộc phân trang 8 dòng/trang),
 * giúp thanh tóm tắt trong Modal luôn khớp 100% với số liệu hiển thị trên biểu đồ Dashboard & Báo cáo.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ReportDrilldownOrderSummaryResponse {

    /** Tổng số đơn hàng khớp bộ lọc trên toàn bộ dữ liệu */
    private long totalOrders;

    /** Tổng số lượng sản phẩm trên toàn bộ các đơn khớp bộ lọc */
    private long totalOrderQuantity;

    /** Tổng giá trị thực thu hóa đơn (finalAmount) của toàn bộ các đơn khớp bộ lọc */
    private BigDecimal totalOrderAmount;

    /** Tổng số lượng mặt hàng khớp trực tiếp với productId / categoryId đang lọc */
    private long matchedItemQuantity;

    /** Tổng doanh thu hàng hóa gộp (oi.price * oi.quantity) của riêng mặt hàng/danh mục đang lọc */
    private BigDecimal matchedItemRevenue;

    /** Đánh dấu yêu cầu có đang lọc theo sản phẩm hoặc danh mục cụ thể hay không */
    private boolean itemFiltered;
}
