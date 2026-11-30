package com.web.ap_sports.service.common.impl;

import com.web.ap_sports.service.common.EmailService;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;

/**
 * Lớp triển khai (Implementation) của EmailService giao tiếp qua Spring Mail SMTP.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class EmailServiceImpl implements EmailService {

    private final JavaMailSender mailSender;

    @Value("${spring.mail.username}")
    private String fromEmail;

    @Override
    @org.springframework.scheduling.annotation.Async
    public void sendActivationEmail(String toEmail, String userName, String activationToken) {
        String activationUrl = "http://localhost:3000/activate?token=" + activationToken;

        log.info("==================================================================");
        log.info("⚡ AP SPORTS ACTIVATION LINK FOR {}:", toEmail);
        log.info("{}", activationUrl);
        log.info("==================================================================");

        String htmlContent = """
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 10px; background-color: #ffffff;">
                <div style="text-align: center; padding-bottom: 20px; border-bottom: 2px solid #ff5722;">
                    <h2 style="color: #111827; margin: 0;">⚡ AP SPORTS E-COMMERCE</h2>
                </div>
                <div style="padding: 20px 0;">
                    <p style="font-size: 16px; color: #374151;">Xin chào <strong>%s</strong>,</p>
                    <p style="font-size: 15px; color: #4b5563; line-height: 1.6;">Cảm ơn bạn đã đăng ký tài khoản tại <strong>AP Sports</strong>. Để bắt đầu trải nghiệm mua sắm trang thiết bị thể thao cao cấp, vui lòng bấm vào nút bên dưới để kích hoạt tài khoản của bạn:</p>
                    <div style="text-align: center; margin: 30px 0;">
                        <a href="%s" style="background-color: #ff5722; color: #ffffff; padding: 14px 28px; text-decoration: none; font-size: 16px; font-weight: bold; border-radius: 6px; display: inline-block; box-shadow: 0 4px 6px rgba(255, 87, 34, 0.3);">
                            ⚡ KÍCH HOẠT TÀI KHOẢN NGUYÊN BẢN
                        </a>
                    </div>
                    <p style="font-size: 13px; color: #6b7280;">Hoặc sao chép đường dẫn sau dán vào trình duyệt: <br><a href="%s" style="color: #ff5722;">%s</a></p>
                </div>
                <div style="border-top: 1px solid #e5e7eb; padding-top: 15px; text-align: center; font-size: 12px; color: #9ca3af;">
                    <p>Nếu bạn không thực hiện đăng ký này, vui lòng bỏ qua email này.</p>
                    <p>© 2026 AP Sports Enterprise. All rights reserved.</p>
                </div>
            </div>
            """.formatted(userName, activationUrl, activationUrl, activationUrl);

        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, MimeMessageHelper.MULTIPART_MODE_MIXED_RELATED, StandardCharsets.UTF_8.name());
            
            helper.setFrom(fromEmail);
            helper.setTo(toEmail);
            helper.setSubject("⚡ AP Sports - Kích Hoạt Tài Khoản Của Bạn");
            helper.setText(htmlContent, true);

            mailSender.send(message);
            log.info("Đã gửi email kích hoạt thành công đến địa chỉ: {}", toEmail);
        } catch (Exception e) {
            log.warn("Không thể gửi email kích hoạt qua SMTP server ({}), tuy nhiên token đã được tạo. Bạn có thể sử dụng link kích hoạt từ log server: {}", e.getMessage(), activationUrl);
        }
    }

    @Override
    @org.springframework.scheduling.annotation.Async
    public void sendPasswordResetEmail(String toEmail, String userName, String resetToken) {
        String resetUrl = "http://localhost:3000/reset-password?token=" + resetToken + "&email=" + toEmail;

        log.info("==================================================================");
        log.info("🔒 AP SPORTS PASSWORD RESET LINK FOR {}:", toEmail);
        log.info("{}", resetUrl);
        log.info("==================================================================");

        String htmlContent = """
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 10px; background-color: #ffffff;">
                <div style="text-align: center; padding-bottom: 20px; border-bottom: 2px solid #ff5722;">
                    <h2 style="color: #111827; margin: 0;">🔒 AP SPORTS E-COMMERCE</h2>
                </div>
                <div style="padding: 20px 0;">
                    <p style="font-size: 16px; color: #374151;">Xin chào <strong>%s</strong>,</p>
                    <p style="font-size: 15px; color: #4b5563; line-height: 1.6;">Chúng tôi đã nhận được yêu cầu đặt lại mật khẩu cho tài khoản <strong>AP Sports</strong> của bạn. Vui lòng bấm vào nút bên dưới để thiết lập mật khẩu mới (liên kết có hiệu lực trong 15 phút):</p>
                    <div style="text-align: center; margin: 30px 0;">
                        <a href="%s" style="background-color: #ff5722; color: #ffffff; padding: 14px 28px; text-decoration: none; font-size: 16px; font-weight: bold; border-radius: 6px; display: inline-block; box-shadow: 0 4px 6px rgba(255, 87, 34, 0.3);">
                            🔒 ĐẶT LẠI MẬT KHẨU MỚI
                        </a>
                    </div>
                    <p style="font-size: 13px; color: #6b7280;">Hoặc sao chép đường dẫn sau dán vào trình duyệt: <br><a href="%s" style="color: #ff5722;">%s</a></p>
                </div>
                <div style="border-top: 1px solid #e5e7eb; padding-top: 15px; text-align: center; font-size: 12px; color: #9ca3af;">
                    <p>Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email này để bảo vệ tài khoản.</p>
                    <p>© 2026 AP Sports Enterprise. All rights reserved.</p>
                </div>
            </div>
            """.formatted(userName, resetUrl, resetUrl, resetUrl);

        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, MimeMessageHelper.MULTIPART_MODE_MIXED_RELATED, StandardCharsets.UTF_8.name());

            helper.setFrom(fromEmail);
            helper.setTo(toEmail);
            helper.setSubject("🔒 AP Sports - Đặt Lại Mật Khẩu Tài Khoản");
            helper.setText(htmlContent, true);

            mailSender.send(message);
            log.info("Đã gửi email đặt lại mật khẩu thành công đến địa chỉ: {}", toEmail);
        } catch (Exception e) {
            log.warn("Không thể gửi email đặt lại mật khẩu qua SMTP server ({}), tuy nhiên token đã được tạo. Bạn có thể sử dụng link đặt lại mật khẩu từ log server: {}", e.getMessage(), resetUrl);
        }
    }

    private static final java.util.regex.Pattern BASE64_IMAGE_PATTERN =
            java.util.regex.Pattern.compile("src=[\"']data:(image/[^;]+);base64,([^\"']+)[\"']", java.util.regex.Pattern.CASE_INSENSITIVE);

    @Override
    @org.springframework.scheduling.annotation.Async
    public void sendContactReplyEmail(String toEmail, String customerName, String originalMessage, String replyHtmlContent) {
        log.info("==================================================================");
        log.info("📩 AP SPORTS CONTACT REPLY EMAIL TO {}:", toEmail);
        log.info("==================================================================");

        try {
            MimeMessage message = mailSender.createMimeMessage();
            // True parameter enables multipart mode for inline images/attachments
            MimeMessageHelper helper = new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());

            // Process Base64 images inside replyHtmlContent into Inline CID attachments
            java.util.Map<String, Base64ImageAttachment> inlineImages = new java.util.HashMap<>();
            String processedReplyHtml = extractAndReplaceBase64Images(replyHtmlContent, inlineImages);

            String template = """
            <div style="font-family: Arial, Helvetica, sans-serif; max-width: 650px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
                <div style="text-align: center; padding-bottom: 20px; border-bottom: 2px solid #ea580c;">
                    <h2 style="color: #0f172a; margin: 0; font-size: 22px; text-transform: uppercase;">AP SPORTS STORE</h2>
                    <p style="color: #ea580c; margin: 4px 0 0 0; font-size: 12px; font-weight: bold; text-transform: uppercase; letter-spacing: 1px;">Enterprise Customer Care & Support</p>
                </div>
                <div style="padding: 20px 0;">
                    <p style="font-size: 16px; color: #1e293b;">Kính gửi <strong>{{customerName}}</strong>,</p>
                    <p style="font-size: 14px; color: #475569; line-height: 1.6;">Cảm ơn bạn đã liên hệ với <strong>AP Sports Store</strong>. Chúng tôi xin phản hồi nội dung thắc mắc / đóng góp ý kiến của bạn như sau:</p>
                    
                    <!-- Original Question -->
                    <div style="margin: 20px 0; padding: 14px; background-color: #f8fafc; border-left: 4px solid #cbd5e1; border-radius: 6px; font-size: 13px; color: #64748b;">
                        <strong style="color: #334155; display: block; margin-bottom: 4px;">Nội dung bạn đã gửi:</strong>
                        <em style="color: #475569;">"{{originalMessage}}"</em>
                    </div>

                    <!-- Staff Reply Content (HTML Rich Text) -->
                    <div style="margin: 20px 0; padding: 18px; background-color: #fff7ed; border: 1px solid #ffedd5; border-radius: 10px; font-size: 14px; color: #1e293b; line-height: 1.7;">
                        <strong style="color: #ea580c; display: block; margin-bottom: 12px; font-size: 15px; text-transform: uppercase;">💬 Phản hồi từ Ban Quản Trị AP Sports:</strong>
                        <div style="word-break: break-word;">
                            <style>
                                font[size="1"] { font-size: 10px; }
                                font[size="2"] { font-size: 13px; }
                                font[size="3"] { font-size: 16px; }
                                font[size="4"] { font-size: 18px; }
                                font[size="5"] { font-size: 24px; }
                                font[size="6"] { font-size: 32px; }
                                font[size="7"] { font-size: 48px; }
                                img { max-width: 100% !important; height: auto !important; border-radius: 8px; display: block; margin: 10px 0; }
                                h1 { font-size: 22px; font-weight: bold; margin: 12px 0 6px 0; color: #0f172a; }
                                h2 { font-size: 18px; font-weight: bold; margin: 10px 0 4px 0; color: #1e293b; }
                                ul, ol { padding-left: 22px; margin: 8px 0; }
                                li { margin-bottom: 4px; }
                            </style>
                            {{replyHtmlContent}}
                        </div>
                    </div>

                    <p style="font-size: 14px; color: #475569;">Nếu bạn có bất kỳ câu hỏi hoặc cần hỗ trợ thêm, vui lòng phản hồi lại email này hoặc liên hệ hotline CSKH của chúng tôi.</p>
                </div>
                <div style="border-top: 1px solid #e2e8f0; padding-top: 16px; text-align: center; font-size: 12px; color: #94a3b8;">
                    <p style="margin: 2px 0;">Hotline: 0913-193-009 • Email: tqphu240804@gmail.com</p>
                    <p style="margin: 2px 0;">Địa chỉ: Đường Phan Đình Phùng, K10, Phường Trà Vinh, Vĩnh Long</p>
                    <p style="margin: 8px 0 0 0; font-weight: bold; color: #64748b;">© 2026 AP Sports Enterprise. All rights reserved.</p>
                </div>
            </div>
            """;

            String htmlContent = template
                    .replace("{{customerName}}", customerName != null ? customerName : "Người dùng ẩn danh")
                    .replace("{{originalMessage}}", originalMessage != null ? originalMessage : "")
                    .replace("{{replyHtmlContent}}", processedReplyHtml != null ? processedReplyHtml : "");

            helper.setFrom(fromEmail);
            helper.setTo(toEmail);
            helper.setSubject("📩 AP Sports - Phản Hồi Thắc Mắc & Liên Hệ Của Bạn");
            helper.setText(htmlContent, true);

            // Add all extracted inline CID images to MimeMessageHelper
            for (java.util.Map.Entry<String, Base64ImageAttachment> entry : inlineImages.entrySet()) {
                String cid = entry.getKey();
                Base64ImageAttachment att = entry.getValue();
                helper.addInline(cid, new org.springframework.core.io.ByteArrayResource(att.getBytes()), att.getContentType());
            }

            mailSender.send(message);
            log.info("Đã gửi email phản hồi liên hệ (kèm {} ảnh nhúng inline) đến địa chỉ: {}", inlineImages.size(), toEmail);
        } catch (Exception e) {
            log.error("Không thể gửi email phản hồi liên hệ qua SMTP server ({}): {}", e.getMessage(), e.getClass().getName(), e);
        }
    }

    private String extractAndReplaceBase64Images(String html, java.util.Map<String, Base64ImageAttachment> inlineImages) {
        if (html == null || html.isBlank()) return "";

        java.util.regex.Matcher matcher = BASE64_IMAGE_PATTERN.matcher(html);
        StringBuffer sb = new StringBuffer();
        int imgCount = 0;

        while (matcher.find()) {
            String contentType = matcher.group(1);
            String base64Data = matcher.group(2);

            try {
                // Remove line breaks or whitespace in base64 string if present
                String cleanBase64 = base64Data.replaceAll("\\s+", "");
                byte[] imageBytes = java.util.Base64.getDecoder().decode(cleanBase64);
                String cid = "img_embed_" + imgCount + "_" + System.currentTimeMillis();
                inlineImages.put(cid, new Base64ImageAttachment(imageBytes, contentType));

                matcher.appendReplacement(sb, "src=\"cid:" + cid + "\"");
                imgCount++;
            } catch (Exception e) {
                log.warn("Không thể decode base64 image trong email html: {}", e.getMessage());
                matcher.appendReplacement(sb, matcher.group(0));
            }
        }
        matcher.appendTail(sb);
        return sb.toString();
    }

    @Override
    @org.springframework.scheduling.annotation.Async
    public void sendOrderConfirmationEmail(String toEmail, String customerName, String orderCode, String totalAmount, String paymentMethod) {
        log.info("==================================================================");
        log.info("🛒 AP SPORTS ORDER CONFIRMATION EMAIL FOR {}: OrderCode = {}", toEmail, orderCode);
        log.info("==================================================================");

        String htmlContent = """
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 10px; background-color: #ffffff;">
                <div style="text-align: center; padding-bottom: 20px; border-bottom: 2px solid #ea580c;">
                    <h2 style="color: #111827; margin: 0;">⚡ AP SPORTS ENTERPRISE</h2>
                    <p style="color: #ea580c; margin: 4px 0 0 0; font-size: 12px; font-weight: bold; text-transform: uppercase;">Xác Nhận Đặt Hàng Thành Công</p>
                </div>
                <div style="padding: 20px 0;">
                    <p style="font-size: 16px; color: #374151;">Xin chào <strong>%s</strong>,</p>
                    <p style="font-size: 15px; color: #4b5563; line-height: 1.6;">Cảm ơn bạn đã đặt hàng tại <strong>AP Sports Enterprise</strong>. Đơn hàng của bạn đã được ghi nhận trên hệ thống với thông tin như sau:</p>
                    
                    <div style="margin: 20px 0; padding: 16px; background-color: #fff7ed; border: 1px solid #ffedd5; border-radius: 8px;">
                        <p style="margin: 4px 0; font-size: 14px; color: #1e293b;">Mã đơn hàng: <strong style="color: #ea580c;">#%s</strong></p>
                        <p style="margin: 4px 0; font-size: 14px; color: #1e293b;">Tổng tiền thanh toán: <strong>%s đ</strong></p>
                        <p style="margin: 4px 0; font-size: 14px; color: #1e293b;">Phương thức thanh toán: <strong>%s</strong></p>
                    </div>

                    <p style="font-size: 14px; color: #4b5563; line-height: 1.6;">Chúng tôi sẽ nhanh chóng kiểm tra và vận chuyển đơn hàng đến địa chỉ của bạn. Bạn có thể theo dõi hành trình đơn hàng bằng cách truy cập tài khoản của bạn tại trang web.</p>
                </div>
                <div style="border-top: 1px solid #e5e7eb; padding-top: 15px; text-align: center; font-size: 12px; color: #9ca3af;">
                    <p>Nếu có thắc mắc, vui lòng liên hệ hotline: 0913-193-009</p>
                    <p>© 2026 AP Sports Enterprise. All rights reserved.</p>
                </div>
            </div>
            """.formatted(customerName, orderCode, totalAmount, paymentMethod);

        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, MimeMessageHelper.MULTIPART_MODE_MIXED_RELATED, StandardCharsets.UTF_8.name());

            helper.setFrom(fromEmail);
            helper.setTo(toEmail);
            helper.setSubject("⚡ AP Sports - Xác Nhận Đơn Hàng #" + orderCode);
            helper.setText(htmlContent, true);

            mailSender.send(message);
            log.info("Đã gửi email xác nhận đơn hàng #{} thành công đến địa chỉ: {}", orderCode, toEmail);
        } catch (Exception e) {
            log.warn("Không thể gửi email xác nhận đơn hàng qua SMTP server ({}): {}", e.getMessage(), e.getClass().getName());
        }
    }

    @Override
    @org.springframework.scheduling.annotation.Async
    public void sendEInvoiceEmail(String toEmail, com.web.ap_sports.dto.response.admin.AdminOrderDetailResponse orderDetail) {
        if (orderDetail == null) return;
        String orderCode = orderDetail.getOrderCode() != null ? orderDetail.getOrderCode() : "N/A";
        String customerEmail = (toEmail != null && !toEmail.isBlank()) ? toEmail : orderDetail.getCustomerEmail();

        log.info("==================================================================");
        log.info("🧾 PHÁT HÀNH HÓA ĐƠN ĐIỆN TỬ E-INVOICE CHO ĐƠN #{}: {}", orderCode, customerEmail);
        log.info("==================================================================");

        if (customerEmail == null || customerEmail.isBlank()) {
            log.warn("Không thể gửi Hóa đơn điện tử: Email người nhận bị trống.");
            return;
        }

        // 1. Phân tích địa chỉ giao hàng
        String receiverName = orderDetail.getCustomerName() != null ? orderDetail.getCustomerName() : "Khách hàng";
        String receiverPhone = orderDetail.getCustomerPhone() != null ? orderDetail.getCustomerPhone() : "---";
        String receiverAddress = "Chưa cập nhật địa chỉ giao hàng";

        if (orderDetail.getShippingAddress() != null) {
            var addr = orderDetail.getShippingAddress();
            if (addr.getFullName() != null && !addr.getFullName().isBlank()) receiverName = addr.getFullName();
            if (addr.getPhone() != null && !addr.getPhone().isBlank()) receiverPhone = addr.getPhone();
            receiverAddress = String.format("%s, %s",
                    addr.getAddress() != null ? addr.getAddress() : "",
                    addr.getCity() != null ? addr.getCity() : "").replaceAll("^,\\s*", "");
        }

        // 2. Render danh sách sản phẩm mua hàng dạng HTML table
        StringBuilder itemsHtml = new StringBuilder();
        int idx = 1;
        if (orderDetail.getItems() != null && !orderDetail.getItems().isEmpty()) {
            for (var item : orderDetail.getItems()) {
                java.math.BigDecimal unitPrice = item.getPrice() != null ? item.getPrice() : java.math.BigDecimal.ZERO;
                int qty = item.getQuantity() != null ? item.getQuantity() : 1;
                java.math.BigDecimal itemTotal = unitPrice.multiply(java.math.BigDecimal.valueOf(qty));

                String safeProductName = escapeHtml(item.getProductName() != null ? item.getProductName() : "Sản phẩm");
                String variantInfo = "";
                if (item.getColor() != null || item.getSize() != null) {
                    String colorSafe = escapeHtml(item.getColor() != null ? item.getColor() : "");
                    String sizeSafe = escapeHtml(item.getSize() != null ? item.getSize() : "");
                    variantInfo = String.format("<div style=\"font-size: 11px; color: #64748b; margin-top: 2px;\">Phân loại: %s %s</div>",
                            colorSafe,
                            sizeSafe).trim();
                }

                // Hiển thị hình ảnh thumbnail sản phẩm (ưu tiên URL HTTPS Cloudinary, fallback ô chữ cái đầu)
                String thumbHtml;
                if (isSafeHttpUrl(item.getImage())) {
                    thumbHtml = String.format(
                            "<img src=\"%s\" alt=\"%s\" width=\"46\" height=\"46\" style=\"width: 46px; height: 46px; object-fit: cover; border-radius: 8px; border: 1px solid #e2e8f0; display: block;\" />",
                            escapeHtml(item.getImage().trim()),
                            safeProductName
                    );
                } else {
                    String initial = safeProductName.isEmpty() ? "SP" : safeProductName.substring(0, 1).toUpperCase();
                    thumbHtml = String.format(
                            "<div style=\"width: 46px; height: 46px; border-radius: 8px; background-color: #fff7ed; border: 1px solid #fed7aa; color: #ea580c; font-weight: 800; font-size: 15px; line-height: 46px; text-align: center;\">%s</div>",
                            initial
                    );
                }

                itemsHtml.append(String.format("""
                    <tr style="border-bottom: 1px solid #f1f5f9;">
                        <td style="padding: 10px; text-align: center; color: #64748b; font-size: 13px;">%d</td>
                        <td style="padding: 10px; font-size: 13px; color: #0f172a;">
                            <table cellspacing="0" cellpadding="0" border="0">
                                <tr>
                                    <td valign="middle" style="padding-right: 10px;">%s</td>
                                    <td valign="middle">
                                        <strong style="color: #1e293b;">%s</strong>
                                        %s
                                    </td>
                                </tr>
                            </table>
                        </td>
                        <td style="padding: 10px; text-align: center; font-size: 13px; color: #334155;">%d</td>
                        <td style="padding: 10px; text-align: right; font-size: 13px; color: #334155;">%s đ</td>
                        <td style="padding: 10px; text-align: right; font-size: 13px; font-weight: bold; color: #0f172a;">%s đ</td>
                    </tr>
                    """,
                        idx++,
                        thumbHtml,
                        safeProductName,
                        variantInfo,
                        qty,
                        formatMoney(unitPrice),
                        formatMoney(itemTotal)
                ));
            }
        } else {
            itemsHtml.append("""
                <tr>
                    <td colspan="5" style="padding: 15px; text-align: center; color: #94a3b8; font-size: 13px;">Không có chi tiết sản phẩm.</td>
                </tr>
                """);
        }

        // 3. Format số tiền
        String subtotalStr = formatMoney(orderDetail.getTotalPrice());
        String shipFeeStr = formatMoney(orderDetail.getShippingFee());
        String discountStr = formatMoney(orderDetail.getDiscountAmount());
        String finalTotalStr = formatMoney(orderDetail.getFinalAmount());
        String rawMethod = orderDetail.getPaymentMethod();
        String paymentMethodStr = (rawMethod == null || rawMethod.isBlank() || "cash".equalsIgnoreCase(rawMethod.trim()) || "cod".equalsIgnoreCase(rawMethod.trim()))
                ? "COD"
                : rawMethod.trim().toUpperCase();
        String paymentStatusStr = "completed".equalsIgnoreCase(orderDetail.getPaymentStatus()) ? "ĐÃ THÀNH TOÁN" : "CHỜ THANH TOÁN (COD)";
        String issueDateStr = java.time.LocalDateTime.now().format(java.time.format.DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm:ss"));

        ClassPathResource logoResource = new ClassPathResource("static/images/ap-sports_logo.png");
        boolean hasInlineLogo = logoResource.exists();
        String brandHeaderHtml = hasInlineLogo
                ? """
                  <table cellspacing="0" cellpadding="0" border="0" style="margin-bottom: 6px;">
                      <tr>
                          <td valign="middle" style="padding-right: 10px;">
                              <img src="cid:apSportsLogo" alt="AP Sports Store" width="48" height="48" style="width: 48px; height: 48px; object-fit: contain; display: block; border-radius: 8px;" />
                          </td>
                          <td valign="middle">
                              <h2 style="color: #ea580c; margin: 0; font-size: 20px; font-weight: 900; letter-spacing: -0.5px;">AP SPORTS STORE</h2>
                              <p style="margin: 2px 0 0 0; font-size: 11px; color: #64748b; font-weight: bold;">Hệ Thống Phân Phối Dụng Cụ Thể Thao Cao Cấp</p>
                          </td>
                      </tr>
                  </table>
                  """
                : """
                  <h2 style="color: #ea580c; margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.5px;">⚡ AP SPORTS STORE</h2>
                  <p style="margin: 4px 0 0 0; font-size: 12px; color: #64748b;">Hệ Thống Phân Phối Dụng Cụ Thể Thao Cao Cấp</p>
                  """;

        String htmlTemplate = """
            <div style="font-family: Arial, Helvetica, sans-serif; max-width: 680px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff; color: #1e293b;">
                <!-- Header Hóa Đơn -->
                <table width="100%%" cellspacing="0" cellpadding="0" style="border-bottom: 2px solid #ea580c; padding-bottom: 16px; margin-bottom: 20px;">
                    <tr>
                        <td valign="top">
                            %s
                            <p style="margin: 2px 0 0 0; font-size: 11px; color: #94a3b8;">Khuôn viên II, ĐH Cần Thơ, Đường 3/2, Q. Ninh Kiều, TP. Cần Thơ</p>
                            <p style="margin: 2px 0 0 0; font-size: 11px; color: #94a3b8;">Hotline: 0988 776 655 | Email: invoice@apsports.com</p>
                        </td>
                        <td valign="top" align="right">
                            <div style="background-color: #fff7ed; border: 1px solid #ffedd5; padding: 10px 14px; border-radius: 8px; text-align: right;">
                                <h3 style="color: #c2410c; margin: 0; font-size: 15px; font-weight: 800; text-transform: uppercase;">HÓA ĐƠN ĐIỆN TỬ</h3>
                                <p style="margin: 4px 0 0 0; font-size: 12px; color: #1e293b;">Số HĐ: <strong style="color: #ea580c;">#INV-%s</strong></p>
                                <p style="margin: 2px 0 0 0; font-size: 11px; color: #64748b;">Ngày lập: %s</p>
                                <p style="margin: 2px 0 0 0; font-size: 10px; color: #059669; font-weight: bold;">Mã số thuế: 1801234567-VAT</p>
                            </div>
                        </td>
                    </tr>
                </table>

                <!-- Thông tin Bên Bán & Bên Mua -->
                <table width="100%%" cellspacing="0" cellpadding="0" style="margin-bottom: 20px; background-color: #f8fafc; border: 1px solid #f1f5f9; border-radius: 8px; padding: 14px;">
                    <tr>
                        <td width="50%%" valign="top" style="padding-right: 12px; border-right: 1px solid #e2e8f0;">
                            <h4 style="margin: 0 0 8px 0; font-size: 12px; color: #ea580c; text-transform: uppercase; letter-spacing: 0.5px;">🏢 ĐƠN VỊ XUẤT HÀNG (KHO TỔNG)</h4>
                            <p style="margin: 3px 0; font-size: 12px; font-weight: bold; color: #0f172a;">Kho AP Sports Enterprise Cần Thơ</p>
                            <p style="margin: 3px 0; font-size: 12px; color: #475569;">Đại Học Cần Thơ, Đường 3/2, Q. Ninh Kiều</p>
                            <p style="margin: 3px 0; font-size: 12px; color: #475569;">Đại diện: Ban Quản Trị Hệ Thống AP Sports</p>
                        </td>
                        <td width="50%%" valign="top" style="padding-left: 12px;">
                            <h4 style="margin: 0 0 8px 0; font-size: 12px; color: #0284c7; text-transform: uppercase; letter-spacing: 0.5px;">👤 KHÁCH HÀNG NHẬN HÀNG</h4>
                            <p style="margin: 3px 0; font-size: 12px; font-weight: bold; color: #0f172a;">%s</p>
                            <p style="margin: 3px 0; font-size: 12px; color: #475569;">SĐT: <strong>%s</strong></p>
                            <p style="margin: 3px 0; font-size: 12px; color: #475569;">Địa chỉ: %s</p>
                            <p style="margin: 3px 0; font-size: 12px; color: #475569;">Email: %s</p>
                        </td>
                    </tr>
                </table>

                <!-- Bảng Chi Tiết Sản Phẩm -->
                <h4 style="margin: 0 0 10px 0; font-size: 13px; color: #334155; text-transform: uppercase;">📦 CHI TIẾT SẢN PHẨM MUA HÀNG</h4>
                <table width="100%%" cellspacing="0" cellpadding="0" style="border-collapse: collapse; margin-bottom: 20px;">
                    <thead>
                        <tr style="background-color: #f1f5f9; border-bottom: 2px solid #cbd5e1;">
                            <th style="padding: 10px; text-align: center; font-size: 12px; color: #475569; width: 40px;">STT</th>
                            <th style="padding: 10px; text-align: left; font-size: 12px; color: #475569;">Sản Phẩm</th>
                            <th style="padding: 10px; text-align: center; font-size: 12px; color: #475569; width: 60px;">SL</th>
                            <th style="padding: 10px; text-align: right; font-size: 12px; color: #475569; width: 110px;">Đơn Giá</th>
                            <th style="padding: 10px; text-align: right; font-size: 12px; color: #475569; width: 120px;">Thành Tiền</th>
                        </tr>
                    </thead>
                    <tbody>
                        %s
                    </tbody>
                </table>

                <!-- Bảng Bảng Tổng Kết Tài Chính -->
                <table width="100%%" cellspacing="0" cellpadding="0" style="margin-bottom: 20px;">
                    <tr>
                        <td width="50%%" valign="top" style="padding-right: 10px;">
                            <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; padding: 12px; border-radius: 8px;">
                                <p style="margin: 0 0 4px 0; font-size: 12px; color: #475569;">Phương thức thanh toán: <strong style="color: #0f172a;">%s</strong></p>
                                <p style="margin: 0; font-size: 12px; color: #475569;">Trạng thái tài chính: <strong style="color: #059669;">%s</strong></p>
                            </div>
                        </td>
                        <td width="50%%" valign="top">
                            <table width="100%%" cellspacing="0" cellpadding="4" style="font-size: 13px;">
                                <tr>
                                    <td style="color: #64748b;">Tạm tính tiền hàng:</td>
                                    <td align="right" style="color: #1e293b; font-weight: bold;">%s đ</td>
                                </tr>
                                <tr>
                                    <td style="color: #64748b;">Phí vận chuyển (GHN):</td>
                                    <td align="right" style="color: #1e293b;">%s đ</td>
                                </tr>
                                <tr>
                                    <td style="color: #16a34a;">Voucher giảm giá:</td>
                                    <td align="right" style="color: #16a34a; font-weight: bold;">-%s đ</td>
                                </tr>
                                <tr style="border-top: 2px solid #ea580c;">
                                    <td style="font-size: 14px; font-weight: bold; color: #0f172a; padding-top: 8px;">TỔNG TIỀN THANH TOÁN:</td>
                                    <td align="right" style="font-size: 16px; font-weight: 900; color: #ea580c; padding-top: 8px;">%s đ</td>
                                </tr>
                                <tr>
                                    <td colspan="2" align="right" style="font-size: 10px; color: #94a3b8; font-style: italic;">(Đã bao gồm thuế GTGT 8%%)</td>
                                </tr>
                            </table>
                        </td>
                    </tr>
                </table>

                <!-- Chữ Ký Xác Thực & Footer -->
                <div style="border-top: 1px dashed #cbd5e1; padding-top: 16px; text-align: center; font-size: 11px; color: #64748b;">
                    <p style="margin: 0 0 4px 0; font-weight: bold; color: #059669;">✔ HÓA ĐƠN ĐIỆN TỬ KHỞI TẠO HỢP LỆ TỪ HỆ THỐNG AP SPORTS ENTERPRISE ERP</p>
                    <p style="margin: 0;">Mọi thắc mắc về hóa đơn, quý khách vui lòng liên hệ Bộ phận Kế Toán: <strong>0988 776 655</strong></p>
                    <p style="margin: 4px 0 0 0; color: #94a3b8;">© 2026 AP Sports Enterprise. All rights reserved.</p>
                </div>
            </div>
            """.formatted(
                brandHeaderHtml,
                escapeHtml(orderCode),
                issueDateStr,
                escapeHtml(receiverName),
                escapeHtml(receiverPhone),
                escapeHtml(receiverAddress),
                escapeHtml(customerEmail),
                itemsHtml.toString(),
                paymentMethodStr,
                paymentStatusStr,
                subtotalStr,
                shipFeeStr,
                discountStr,
                finalTotalStr
        );

        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, MimeMessageHelper.MULTIPART_MODE_MIXED_RELATED, StandardCharsets.UTF_8.name());

            helper.setFrom(fromEmail);
            helper.setTo(customerEmail);
            helper.setSubject("🧾 [AP SPORTS E-INVOICE] Hóa Đơn Điện Tử Đơn Hàng #" + orderCode);
            helper.setText(htmlTemplate, true);

            // Đính kèm logo AP Sports dạng CID inline để Gmail/Outlook hiển thị trực tiếp không bị lỗi ảnh local
            if (hasInlineLogo) {
                helper.addInline("apSportsLogo", logoResource, "image/png");
            }

            mailSender.send(message);
            log.info("Đã phát hành và gửi thành công Hóa đơn điện tử E-Invoice đơn #{} đến email {}", orderCode, customerEmail);
        } catch (Exception e) {
            log.warn("Không thể gửi email Hóa đơn điện tử qua SMTP ({}): {}", e.getMessage(), e.getClass().getName());
        }
    }

    /**
     * Escape các ký tự HTML đặc biệt để chống HTML Injection trong mẫu Email.
     */
    private String escapeHtml(String input) {
        if (input == null) return "";
        return input
                .replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&#39;");
    }

    /**
     * Kiểm tra URL hình ảnh hợp lệ (chỉ cho phép http/https) trước khi nhúng vào Email HTML.
     */
    private boolean isSafeHttpUrl(String url) {
        if (url == null) return false;
        String trimmed = url.trim().toLowerCase();
        return trimmed.startsWith("https://") || trimmed.startsWith("http://");
    }

    @Override
    @org.springframework.scheduling.annotation.Async
    public void sendRestockAlertEmail(String toEmail, String customerName, String productName, String variantInfo, String productSlug, String variantPrice, String imageUrl) {
        String productUrl = "http://localhost:3000/products/" + productSlug;

        log.info("==================================================================");
        log.info("🔔 AP SPORTS RESTOCK ALERT EMAIL TO {}:", toEmail);
        log.info("Sản phẩm: {} ({}) - Giá: {}", productName, variantInfo, variantPrice);
        log.info("Link: {}", productUrl);
        log.info("==================================================================");

        String displayImage = (imageUrl != null && !imageUrl.isBlank())
                ? imageUrl
                : "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=600&q=80";

        String htmlContent = """
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 620px; margin: 0 auto; background-color: #0b0f19; border-radius: 16px; overflow: hidden; border: 1px solid #1f2937; color: #f3f4f6;">
                <!-- Header Banner -->
                <div style="background: linear-gradient(135deg, #ea580c 0%%, #f97316 50%%, #e11d48 100%%); padding: 32px 24px; text-align: center;">
                    <div style="display: inline-block; background-color: rgba(255, 255, 255, 0.2); padding: 6px 14px; border-radius: 9999px; font-size: 12px; font-weight: 700; letter-spacing: 1px; color: #ffffff; text-transform: uppercase; margin-bottom: 12px;">
                        ⚡ AP SPORTS INVENTORY NOTIFICATION
                    </div>
                    <h1 style="margin: 0; font-size: 26px; font-weight: 800; color: #ffffff; text-shadow: 0 2px 4px rgba(0,0,0,0.2);">
                        HÀNG ĐÃ CÓ MẶT TẠI KHO!
                    </h1>
                    <p style="margin: 8px 0 0 0; color: rgba(255, 255, 255, 0.9); font-size: 15px;">
                        Sản phẩm thể thao bạn chờ đợi đã chính thức được bổ sung số lượng
                    </p>
                </div>

                <!-- Body Content -->
                <div style="padding: 28px 24px; background-color: #111827;">
                    <p style="font-size: 16px; color: #e5e7eb; margin: 0 0 16px 0;">
                        Xin chào <strong style="color: #f97316;">%s</strong>,
                    </p>
                    <p style="font-size: 14px; color: #9ca3af; line-height: 1.6; margin: 0 0 24px 0;">
                        Chúng tôi rất vui thông báo biến thể sản phẩm mà bạn đã đăng ký theo dõi trước đây vừa được kiểm đếm và nhập kho thành công. Số lượng có hạn, hãy nhanh tay đặt hàng ngay hôm nay!
                    </p>

                    <!-- Product Card -->
                    <div style="background-color: #1f2937; border-radius: 12px; border: 1px solid #374151; padding: 20px; margin-bottom: 24px;">
                        <table style="width: 100%%; border-collapse: collapse;">
                            <tr>
                                <td style="width: 120px; vertical-align: top; padding-right: 18px;">
                                    <img src="%s" alt="%s" style="width: 120px; height: 120px; object-fit: cover; border-radius: 10px; border: 1px solid #4b5563;" />
                                </td>
                                <td style="vertical-align: top;">
                                    <h3 style="margin: 0 0 8px 0; font-size: 18px; color: #ffffff; font-weight: 700; line-height: 1.3;">
                                        %s
                                    </h3>
                                    <div style="margin-bottom: 8px;">
                                        <span style="display: inline-block; background-color: #374151; color: #60a5fa; font-size: 13px; font-weight: 600; padding: 3px 10px; border-radius: 6px;">
                                            Phân loại: %s
                                        </span>
                                    </div>
                                    <div style="font-size: 20px; font-weight: 800; color: #22c55e; margin-bottom: 6px;">
                                        %s VNĐ
                                    </div>
                                    <div style="font-size: 12px; color: #10b981; display: flex; align-items: center; gap: 4px;">
                                        ● Sẵn sàng xuất kho ngay lập tức
                                    </div>
                                </td>
                            </tr>
                        </table>
                    </div>

                    <!-- Call to Action Button -->
                    <div style="text-align: center; margin: 28px 0 20px 0;">
                        <a href="%s" style="display: inline-block; background: linear-gradient(135deg, #ea580c 0%%, #f97316 100%%); color: #ffffff; text-decoration: none; font-size: 16px; font-weight: 700; padding: 14px 36px; border-radius: 10px; box-shadow: 0 6px 20px rgba(234, 88, 12, 0.4); text-transform: uppercase; letter-spacing: 0.5px;">
                            ⚡ MUA NGAY SẢN PHẨM NÀY
                        </a>
                    </div>
                    <p style="text-align: center; font-size: 12px; color: #6b7280; margin: 0;">
                        Liên kết trực tiếp: <a href="%s" style="color: #f97316; text-decoration: underline;">%s</a>
                    </p>
                </div>

                <!-- Footer -->
                <div style="background-color: #0b0f19; padding: 20px 24px; text-align: center; border-top: 1px solid #1f2937; font-size: 12px; color: #6b7280; line-height: 1.5;">
                    <p style="margin: 0 0 6px 0;">
                        Bạn nhận được thông báo này do tài khoản của bạn đã yêu cầu nhận tin khi biến thể sản phẩm này về hàng.
                    </p>
                    <p style="margin: 0;">
                        © 2026 AP Sports Enterprise. Bản quyền thuộc về Hệ thống Thể thao Cao cấp AP Sports.
                    </p>
                </div>
            </div>
            """.formatted(
                customerName != null ? customerName : "Quý khách",
                displayImage,
                productName,
                productName,
                variantInfo != null ? variantInfo : "Mặc định",
                variantPrice != null ? variantPrice : "Liên hệ",
                productUrl,
                productUrl,
                productUrl
            );

        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, MimeMessageHelper.MULTIPART_MODE_MIXED_RELATED, StandardCharsets.UTF_8.name());

            helper.setFrom(fromEmail);
            helper.setTo(toEmail);
            helper.setSubject("🔔 [AP SPORTS] Sản phẩm " + productName + " (" + variantInfo + ") đã có hàng trở lại!");
            helper.setText(htmlContent, true);

            mailSender.send(message);
            log.info("Đã gửi thành công email Restock Alert cho khách hàng {} tại địa chỉ {}", customerName, toEmail);
        } catch (Exception e) {
            log.warn("Không thể gửi email Restock Alert qua SMTP ({}), log liên kết mua hàng: {}", e.getMessage(), productUrl);
        }
    }

    private String formatMoney(java.math.BigDecimal amount) {
        if (amount == null) return "0";
        return String.format("%,d", amount.longValue()).replace(',', '.');
    }

    @lombok.AllArgsConstructor
    @lombok.Getter
    private static class Base64ImageAttachment {
        private final byte[] bytes;
        private final String contentType;
    }
}
