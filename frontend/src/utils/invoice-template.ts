import { STORE_LOCATION_CONSTANTS } from '@/constants/location-constants';
import { OrderItem, OrderResponse } from '@/types/order';
import { AdminOrderDetail } from '@/types/admin-order';

export type InvoicePaperFormat = 'B300' | 'A4';

export interface PrintableOrderData {
  orderCode: string;
  createdAt?: string;
  status?: string;
  paymentMethod?: string;
  paymentStatus?: string;
  customerName: string;
  customerPhone: string;
  shippingAddressText: string;
  trackingCode?: string;
  shippingProvider?: string;
  staffName?: string;
  couponCode?: string;
  totalPrice: number;
  shippingFee: number;
  discountAmount: number;
  finalAmount: number;
  note?: string;
  items: OrderItem[];
}

/**
 * Làm sạch chuỗi ký tự đặc biệt trước khi đưa vào HTML hóa đơn nhằm chống Stored XSS.
 */
export function escapeHtml(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatMoneyVnd(amount?: number): string {
  const safe = typeof amount === 'number' && Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
  }).format(safe);
}

function formatDateTimeVi(dateStr?: string): string {
  if (!dateStr) return '---';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return '---';
  return parsed.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatVariantSummary(item: OrderItem): string {
  if (item.variantSummary && item.variantSummary.trim()) {
    return item.variantSummary.trim();
  }
  if (item.attributes) {
    try {
      if (item.attributes.startsWith('{')) {
        const parsed = JSON.parse(item.attributes) as Record<string, unknown>;
        const parts = Object.entries(parsed).map(([k, v]) => `${k}: ${String(v)}`);
        if (parts.length > 0) return parts.join(' | ');
      }
    } catch {
      // Bỏ qua nếu không phải JSON
    }
  }
  const parts: string[] = [];
  if (item.color) parts.push(`Màu: ${item.color}`);
  if (item.size) parts.push(`Size: ${item.size}`);
  return parts.join(' | ');
}

function resolvePaymentStatusLabel(status?: string): string {
  switch ((status || '').toLowerCase()) {
    case 'completed':
      return 'Đã thanh toán';
    case 'refunded':
      return 'Đã hoàn tiền';
    case 'failed':
      return 'Thanh toán thất bại';
    default:
      return 'Chờ thanh toán';
  }
}

/**
 * Chuẩn hóa dữ liệu đơn hàng từ cả giao diện Khách hàng và Quản trị sang cấu trúc in thống nhất.
 */
export function normalizeOrderForPrint(
  order: OrderResponse | AdminOrderDetail | null | undefined
): PrintableOrderData | null {
  if (!order) return null;

  const addr = order.shippingAddress;
  const fullAddress = addr
    ? [addr.address, addr.city].filter((part) => Boolean(part && part.trim())).join(', ')
    : 'Nhận tại cửa hàng / Chưa cập nhật';

  const adminOrder = order as Partial<AdminOrderDetail>;
  const customerOrder = order as Partial<OrderResponse>;

  const customerName =
    addr?.fullName || adminOrder.customerName || 'Khách hàng AP Sports';
  const customerPhone =
    addr?.phone || adminOrder.customerPhone || '---';
  const staffName =
    customerOrder.staffName || adminOrder.processedByStaff?.name || undefined;

  return {
    orderCode: order.orderCode,
    createdAt: order.createdAt,
    status: order.status,
    paymentMethod: order.paymentMethod || 'COD',
    paymentStatus: order.paymentStatus || 'pending',
    customerName,
    customerPhone,
    shippingAddressText: fullAddress,
    trackingCode: order.trackingCode,
    shippingProvider: order.shippingProvider,
    staffName,
    couponCode: order.couponCode,
    totalPrice: order.totalPrice ?? 0,
    shippingFee: order.shippingFee ?? 0,
    discountAmount: order.discountAmount ?? 0,
    finalAmount: order.finalAmount ?? 0,
    note: order.note,
    items: Array.isArray(order.items) ? order.items : [],
  };
}

/**
 * Sinh tài liệu HTML hoàn chỉnh chuẩn in ấn cho khổ nhiệt B300 (80mm) hoặc khổ văn phòng A4.
 */
export function buildInvoiceHtml(
  data: PrintableOrderData,
  format: InvoicePaperFormat
): string {
  const safeStoreName = escapeHtml(STORE_LOCATION_CONSTANTS.STORE_NAME);
  const safeStoreAddr = escapeHtml(STORE_LOCATION_CONSTANTS.STORE_ADDRESS);
  const safeOrderCode = escapeHtml(data.orderCode);
  const safeCreatedAt = escapeHtml(formatDateTimeVi(data.createdAt));
  const safeCustomerName = escapeHtml(data.customerName);
  const safeCustomerPhone = escapeHtml(data.customerPhone);
  const safeAddress = escapeHtml(data.shippingAddressText);
  const safePaymentMethod = escapeHtml((data.paymentMethod || 'COD').toUpperCase());
  const safePaymentStatus = escapeHtml(resolvePaymentStatusLabel(data.paymentStatus));
  const safeTracking = data.trackingCode ? escapeHtml(data.trackingCode) : '';
  const safeStaff = data.staffName ? escapeHtml(data.staffName) : '';
  const safeNote = data.note ? escapeHtml(data.note) : '';
  const safeCoupon = data.couponCode ? escapeHtml(data.couponCode) : '';

  if (format === 'B300') {
    const itemRows = data.items
      .map((item, idx) => {
        const variantText = formatVariantSummary(item);
        const lineTotal = (item.price || 0) * (item.quantity || 0);
        return `
          <div class="item-block">
            <div class="item-name">${idx + 1}. ${escapeHtml(item.productName)}</div>
            ${variantText ? `<div class="item-meta">${escapeHtml(variantText)}</div>` : ''}
            <div class="item-price-row">
              <span>${escapeHtml(item.quantity)} x ${escapeHtml(formatMoneyVnd(item.price))}</span>
              <strong>${escapeHtml(formatMoneyVnd(lineTotal))}</strong>
            </div>
          </div>
        `;
      })
      .join('');

    return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>Hóa Đơn B300 #${safeOrderCode}</title>
  <style>
    @page { size: 80mm auto; margin: 4mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0 auto;
      padding: 14px 12px;
      width: 300px;
      max-width: 100%;
      font-family: 'Segoe UI', Tahoma, Arial, sans-serif;
      font-size: 11px;
      line-height: 1.45;
      color: #111827;
      background: #ffffff;
    }
    @media print {
      body { padding: 4px; }
    }
    .center { text-align: center; }
    .brand { font-size: 15px; font-weight: 900; letter-spacing: 0.5px; text-transform: uppercase; }
    .store-addr { font-size: 10px; color: #374151; margin-top: 2px; }
    .title { font-size: 13px; font-weight: 800; text-transform: uppercase; margin: 8px 0 4px; }
    .divider { border-top: 1px dashed #6b7280; margin: 8px 0; }
    .row { display: flex; justify-content: space-between; gap: 6px; margin-bottom: 3px; }
    .muted { color: #4b5563; }
    .item-block { padding: 4px 0; border-bottom: 1px dotted #d1d5db; }
    .item-name { font-weight: 700; }
    .item-meta { font-size: 10px; color: #4b5563; }
    .item-price-row { display: flex; justify-content: space-between; margin-top: 2px; }
    .total-row { display: flex; justify-content: space-between; font-size: 13px; font-weight: 900; margin-top: 4px; }
    .note-box { margin-top: 6px; padding: 5px; border: 1px dashed #9ca3af; font-size: 10px; }
    .footer { text-align: center; font-size: 10px; color: #4b5563; margin-top: 10px; }
  </style>
</head>
<body>
  <div class="center">
    <div class="brand">${safeStoreName}</div>
    <div class="store-addr">${safeStoreAddr}</div>
    <div class="title">Phiếu Hóa Đơn (B300)</div>
    <div><strong>#${safeOrderCode}</strong></div>
    <div class="muted">${safeCreatedAt}</div>
  </div>

  <div class="divider"></div>

  <div>
    <div><strong>Khách hàng:</strong> ${safeCustomerName}</div>
    <div><strong>Điện thoại:</strong> ${safeCustomerPhone}</div>
    <div><strong>Địa chỉ:</strong> ${safeAddress}</div>
    ${safeTracking ? `<div><strong>Mã GHN:</strong> ${safeTracking}</div>` : ''}
    ${safeStaff ? `<div><strong>Nhân viên:</strong> ${safeStaff}</div>` : ''}
  </div>

  <div class="divider"></div>

  <div>${itemRows}</div>

  <div class="divider"></div>

  <div>
    <div class="row"><span class="muted">Tạm tính:</span><span>${escapeHtml(formatMoneyVnd(data.totalPrice))}</span></div>
    <div class="row"><span class="muted">Phí vận chuyển:</span><span>${escapeHtml(formatMoneyVnd(data.shippingFee))}</span></div>
    ${
      data.discountAmount > 0
        ? `<div class="row"><span class="muted">Giảm giá${safeCoupon ? ` (${safeCoupon})` : ''}:</span><span>-${escapeHtml(formatMoneyVnd(data.discountAmount))}</span></div>`
        : ''
    }
    <div class="total-row">
      <span>TỔNG THANH TOÁN:</span>
      <span>${escapeHtml(formatMoneyVnd(data.finalAmount))}</span>
    </div>
    <div class="row" style="margin-top:4px;">
      <span class="muted">Thanh toán:</span>
      <span><strong>${safePaymentMethod}</strong> (${safePaymentStatus})</span>
    </div>
  </div>

  ${safeNote ? `<div class="note-box"><strong>Ghi chú:</strong> ${safeNote}</div>` : ''}

  <div class="footer">
    <div>Cảm ơn quý khách đã mua sắm tại AP Sports!</div>
    <div>Hỗ trợ đổi trả chính hãng trong 7 ngày.</div>
  </div>
</body>
</html>`;
  }

  // Khổ văn phòng A4 (210mm x 297mm)
  const tableRows = data.items
    .map((item, idx) => {
      const variantText = formatVariantSummary(item);
      const skuText = item.sku ? `SKU: ${item.sku}` : '';
      const subText = [skuText, variantText].filter(Boolean).join(' • ');
      const lineTotal = (item.price || 0) * (item.quantity || 0);
      return `
        <tr>
          <td class="text-center">${idx + 1}</td>
          <td>
            <div class="prod-name">${escapeHtml(item.productName)}</div>
            ${subText ? `<div class="prod-sub">${escapeHtml(subText)}</div>` : ''}
          </td>
          <td class="text-center">${escapeHtml(item.quantity)}</td>
          <td class="text-right">${escapeHtml(formatMoneyVnd(item.price))}</td>
          <td class="text-right"><strong>${escapeHtml(formatMoneyVnd(lineTotal))}</strong></td>
        </tr>
      `;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>Hóa Đơn A4 #${safeOrderCode}</title>
  <style>
    @page { size: A4; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0 auto;
      padding: 28px 32px 32px;
      max-width: 780px;
      font-family: 'Segoe UI', Tahoma, Arial, sans-serif;
      font-size: 12px;
      line-height: 1.5;
      color: #0f172a;
      background: #ffffff;
    }
    @media print {
      body { padding: 0; max-width: none; }
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #ea580c;
      padding-bottom: 12px;
      margin-bottom: 16px;
      gap: 16px;
    }
    .brand { font-size: 20px; font-weight: 900; color: #ea580c; text-transform: uppercase; }
    .store-meta { font-size: 11px; color: #475569; margin-top: 4px; max-width: 360px; }
    .doc-box { text-align: right; }
    .doc-title { font-size: 18px; font-weight: 900; text-transform: uppercase; color: #0f172a; }
    .doc-code { font-family: monospace; font-size: 13px; font-weight: 800; color: #ea580c; margin-top: 2px; }
    .info-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
      margin-bottom: 16px;
    }
    .info-card {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 10px 12px;
      background: #f8fafc;
    }
    .info-card-title {
      font-size: 10px;
      font-weight: 800;
      text-transform: uppercase;
      color: #475569;
      margin-bottom: 6px;
      letter-spacing: 0.4px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 16px;
    }
    th {
      background: #f1f5f9;
      color: #0f172a;
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      border: 1px solid #cbd5e1;
      padding: 8px 10px;
      text-align: left;
    }
    td {
      border: 1px solid #cbd5e1;
      padding: 8px 10px;
      vertical-align: top;
    }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .prod-name { font-weight: 700; color: #0f172a; }
    .prod-sub { font-size: 10.5px; color: #475569; margin-top: 2px; }
    .bottom-grid {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 20px;
    }
    .note-panel {
      flex: 1;
      border: 1px dashed #cbd5e1;
      border-radius: 8px;
      padding: 10px 12px;
      font-size: 11px;
      color: #334155;
      min-height: 84px;
    }
    .summary-panel {
      width: 290px;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 10px 14px;
      background: #f8fafc;
    }
    .sum-row {
      display: flex;
      justify-content: space-between;
      margin-bottom: 5px;
      font-size: 12px;
    }
    .sum-total {
      border-top: 1.5px solid #94a3b8;
      padding-top: 8px;
      margin-top: 6px;
      font-size: 14px;
      font-weight: 900;
      color: #ea580c;
    }
    .sign-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 24px;
      margin-top: 28px;
      text-align: center;
      font-size: 11.5px;
    }
    .sign-title { font-weight: 800; text-transform: uppercase; }
    .sign-sub { font-size: 10.5px; color: #64748b; margin-top: 2px; margin-bottom: 48px; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">${safeStoreName}</div>
      <div class="store-meta">${safeStoreAddr}</div>
    </div>
    <div class="doc-box">
      <div class="doc-title">Hóa Đơn Bán Hàng (A4)</div>
      <div class="doc-code">#${safeOrderCode}</div>
      <div style="font-size:11px; color:#475569; margin-top:2px;">Ngày đặt: ${safeCreatedAt}</div>
    </div>
  </div>

  <div class="info-grid">
    <div class="info-card">
      <div class="info-card-title">Thông Tin Người Nhận</div>
      <div><strong>Họ tên:</strong> ${safeCustomerName}</div>
      <div><strong>Số điện thoại:</strong> ${safeCustomerPhone}</div>
      <div><strong>Địa chỉ giao:</strong> ${safeAddress}</div>
    </div>
    <div class="info-card">
      <div class="info-card-title">Thanh Toán &amp; Vận Chuyển</div>
      <div><strong>Phương thức:</strong> ${safePaymentMethod}</div>
      <div><strong>Trạng thái TT:</strong> ${safePaymentStatus}</div>
      <div><strong>Mã vận đơn GHN:</strong> ${safeTracking || 'Đang cập nhật'}</div>
      ${safeStaff ? `<div><strong>Nhân viên xác nhận:</strong> ${safeStaff}</div>` : ''}
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th class="text-center" style="width:44px;">STT</th>
        <th>Sản Phẩm &amp; Phân Loại</th>
        <th class="text-center" style="width:56px;">SL</th>
        <th class="text-right" style="width:115px;">Đơn Giá</th>
        <th class="text-right" style="width:125px;">Thành Tiền</th>
      </tr>
    </thead>
    <tbody>
      ${tableRows}
    </tbody>
  </table>

  <div class="bottom-grid">
    <div class="note-panel">
      <strong>Ghi chú đơn hàng:</strong>
      <div style="margin-top:4px;">${safeNote || 'Không có ghi chú thêm từ khách hàng.'}</div>
    </div>

    <div class="summary-panel">
      <div class="sum-row"><span>Tạm tính tiền hàng:</span><span>${escapeHtml(formatMoneyVnd(data.totalPrice))}</span></div>
      <div class="sum-row"><span>Phí vận chuyển (GHN):</span><span>${escapeHtml(formatMoneyVnd(data.shippingFee))}</span></div>
      <div class="sum-row">
        <span>Giảm giá${safeCoupon ? ` (${safeCoupon})` : ''}:</span>
        <span>-${escapeHtml(formatMoneyVnd(data.discountAmount))}</span>
      </div>
      <div class="sum-row sum-total">
        <span>TỔNG THANH TOÁN:</span>
        <span>${escapeHtml(formatMoneyVnd(data.finalAmount))}</span>
      </div>
    </div>
  </div>

  <div class="sign-grid">
    <div>
      <div class="sign-title">Người Lập Phiếu / Cửa Hàng</div>
      <div class="sign-sub">(Ký, ghi rõ họ tên)</div>
    </div>
    <div>
      <div class="sign-title">Người Nhận Hàng</div>
      <div class="sign-sub">(Ký, xác nhận đã kiểm tra hàng)</div>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Thực hiện in hóa đơn thông qua iframe ẩn nhằm tách biệt hoàn toàn CSS giấy in trắng khỏi giao diện Dark/Light.
 */
export function printInvoiceHtml(html: string): void {
  if (typeof document === 'undefined' || !html) return;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');

  const cleanup = () => {
    setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    }, 1000);
  };

  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      cleanup();
    }
  };

  iframe.srcdoc = html;
  document.body.appendChild(iframe);
}
