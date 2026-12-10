package com.web.ap_sports.entity;

import com.web.ap_sports.enums.OrderStatus;
import jakarta.persistence.*;
import lombok.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "orders")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Order {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "order_code", unique = true)
    private String orderCode;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "processed_by_staff_id")
    private User processedByStaff;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assigned_shipper_id")
    private User assignedShipper;

    @Column(name = "total_price", nullable = false, precision = 10, scale = 2)
    private BigDecimal totalPrice;

    @Column(name = "shipping_fee", precision = 10, scale = 2)
    private BigDecimal shippingFee;

    @Column(name = "discount_amount", precision = 10, scale = 2)
    private BigDecimal discountAmount;

    @Column(name = "final_amount", precision = 10, scale = 2)
    private BigDecimal finalAmount;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private OrderStatus status; // pending, confirmed, processing, shipping, shipped, delivered, completed, cancelled, returned, payment_failed

    public void setStatus(String statusStr) {
        this.status = OrderStatus.fromString(statusStr);
    }

    public void setStatus(OrderStatus status) {
        this.status = status;
    }

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "shipping_address_id", nullable = false)
    private ShippingAddress shippingAddress;

    @Column(name = "shipping_provider")
    private String shippingProvider; // GHN, GHTK, INTERNAL

    @Column(name = "tracking_code")
    private String trackingCode;

    // DEPRECATED: Không dùng GPS địa chỉ khách hàng nữa, thay vào đó dùng ghnStationLatitude & ghnStationLongitude (Trạm GHN gần nhất)
    @Column(name = "gps_latitude")
    private Double gpsLatitude;

    // DEPRECATED: Không dùng GPS địa chỉ khách hàng nữa, thay vào đó dùng ghnStationLatitude & ghnStationLongitude (Trạm GHN gần nhất)
    @Column(name = "gps_longitude")
    private Double gpsLongitude;

    @Column(name = "ghn_station_id")
    private Integer ghnStationId;

    @Column(name = "ghn_station_name")
    private String ghnStationName;

    @Column(name = "ghn_station_address", columnDefinition = "TEXT")
    private String ghnStationAddress;

    @Column(name = "ghn_station_latitude")
    private Double ghnStationLatitude;

    @Column(name = "ghn_station_longitude")
    private Double ghnStationLongitude;

    @Column(columnDefinition = "TEXT")
    private String note;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "coupon_id")
    private Coupon coupon;

    @Builder.Default
    @Column(name = "stock_released", nullable = false, columnDefinition = "boolean default false")
    private boolean stockReleased = false;

    // Quản lý kiểm đếm Barcode đóng gói đơn hàng trước khi xuất kho
    @Builder.Default
    @Column(name = "pack_verified", nullable = false, columnDefinition = "boolean default false")
    private Boolean packVerified = false;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "packed_by_user_id")
    private User packedBy;

    @Column(name = "packed_at")
    private LocalDateTime packedAt;

    // Cờ đánh dấu và thời điểm phát hành Hóa đơn điện tử E-Invoice (chống phát hành trùng)
    @Builder.Default
    @Column(name = "einvoice_sent", nullable = false, columnDefinition = "boolean default false")
    private Boolean einvoiceSent = false;

    @Column(name = "einvoice_sent_at")
    private LocalDateTime einvoiceSentAt;

    // Trạng thái kiểm tra hàng hoàn trả về kho ('RESTOCKED' | 'DAMAGED' | null)
    @Column(name = "return_inspection_result", length = 30)
    private String returnInspectionResult;

    @Column(name = "return_inspected_at")
    private LocalDateTime returnInspectedAt;

    // Thời điểm Shipper / Hệ thống xác nhận giao hàng thành công lần đầu (làm mốc tính hạn trả hàng 7 ngày)
    @Column(name = "delivered_at")
    private LocalDateTime deliveredAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "return_inspected_by_user_id")
    private User returnInspectedBy;

    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    @PrePersist
    protected void onCreate() {
        if (status == null) status = OrderStatus.pending;
        if (shippingFee == null) shippingFee = BigDecimal.ZERO;
        if (discountAmount == null) discountAmount = BigDecimal.ZERO;
        if (packVerified == null) packVerified = false;
        if (einvoiceSent == null) einvoiceSent = false;
        createdAt = LocalDateTime.now();
        updatedAt = LocalDateTime.now();
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = LocalDateTime.now();
    }
}
