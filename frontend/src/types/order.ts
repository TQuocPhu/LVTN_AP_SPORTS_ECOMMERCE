import { ShippingAddress } from './address';
import { DeliveryReview } from './delivery-review';

export interface CreateOrderRequest {
  shippingAddressId: number;
  paymentMethod: 'COD' | 'VNPAY';
  couponCode?: string;
  note?: string;
  shippingFee?: number;
  cartItemIds?: number[];
}

export interface OrderItem {
  id: number;
  productId: number;
  productName: string;
  productSlug: string;
  variantId?: number;
  sku?: string;
  barcode?: string;
  color?: string;
  size?: string;
  attributes?: string;
  variantSummary?: string;
  quantity: number;
  price: number;
  image?: string;
  isReviewed?: boolean;
}

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'shipping'
  | 'shipped'
  | 'delivered'
  | 'completed'
  | 'cancelled'
  | 'returned'
  | 'payment_failed';

export type PaymentStatus = 'pending' | 'completed' | 'failed' | 'refunded';

export interface OrderResponse {
  id: number;
  orderCode: string;
  totalPrice: number;
  shippingFee: number;
  discountAmount: number;
  finalAmount: number;
  status: OrderStatus | string;
  paymentMethod: 'COD' | 'VNPAY' | string;
  paymentStatus: PaymentStatus | string;
  paymentCreatedAt?: string;
  paymentUrl?: string;
  couponCode?: string;
  couponName?: string;
  shippingAddress?: ShippingAddress;
  trackingCode?: string;
  shippingProvider?: string;

  // không sử dụng gpsLatitude
  gpsLatitude?: number;
  // không sử dụng gpsLongitude
  gpsLongitude?: number;
  
  ghnStationId?: number;
  ghnStationName?: string;
  ghnStationAddress?: string;
  ghnStationLatitude?: number;
  ghnStationLongitude?: number;
  staffName?: string;
  shipperName?: string;
  shipperPhone?: string;
  note?: string;
  packVerified?: boolean;
  packedByName?: string;
  packedAt?: string;
  deliveryReview?: DeliveryReview | null;
  items: OrderItem[];
  deliveredAt?: string;
  returnDeadline?: string;
  returnEligible?: boolean;
  returnEligibilityNote?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ScannedPackItem {
  variantId: number;
  barcode: string;
  scannedQuantity: number;
}

export interface VerifyOrderPackRequest {
  scannedItems: ScannedPackItem[];
  note?: string;
}

/**
 * Phản hồi từ API mua lại đơn hàng cũ vào giỏ hàng hiện tại.
 */
export interface ReorderResponse {
  orderCode: string;
  addedCount: number;
  addedItems: string[];
  skippedItems: string[];
  adjustedItems: string[];
  message: string;
}
