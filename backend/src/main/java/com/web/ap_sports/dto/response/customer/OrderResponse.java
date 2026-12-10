package com.web.ap_sports.dto.response.customer;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class OrderResponse {
    private Long id;
    private String orderCode;
    private BigDecimal totalPrice;
    private BigDecimal shippingFee;
    private BigDecimal discountAmount;
    private BigDecimal finalAmount;
    private String status; // pending, confirmed, processing, shipping, delivered, canceled, returned, payment_failed
    private String paymentMethod; // COD, VNPAY
    private String paymentStatus; // pending, completed, failed
    private LocalDateTime paymentCreatedAt; // Thời điểm khởi tạo giao dịch thanh toán (bảng payments.created_at)
    private String paymentUrl; // Dành riêng cho VNPay khi cần thanh toán / thanh toán lại
    private String couponCode;
    private String couponName;
    private ShippingAddressResponse shippingAddress;
    
    // Mã vận đơn GHN & Tọa độ giao hàng
    private String trackingCode;
    private String shippingProvider;
    private Double gpsLatitude;
    private Double gpsLongitude;

    // Thông tin bưu cục / kho GHN gần nhất
    private Integer ghnStationId;
    private String ghnStationName;
    private String ghnStationAddress;
    private Double ghnStationLatitude;
    private Double ghnStationLongitude;

    // Thông tin nhân viên xác nhận & Shipper giao hàng
    private String staffName;
    private String shipperName;
    private String shipperPhone;

    private String note;
    private Boolean packVerified;
    private DeliveryReviewResponse deliveryReview;
    private List<OrderItemResponse> items;
    private LocalDateTime deliveredAt;
    private LocalDateTime returnDeadline;
    private Boolean returnEligible;
    private String returnEligibilityNote;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
