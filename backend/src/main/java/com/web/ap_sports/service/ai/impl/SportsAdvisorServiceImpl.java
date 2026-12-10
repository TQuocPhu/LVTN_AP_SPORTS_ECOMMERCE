package com.web.ap_sports.service.ai.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.web.ap_sports.dto.request.ai.AiSportsAdvisorRequest;
import com.web.ap_sports.dto.response.ai.AiSportsAdvisorResponse;
import com.web.ap_sports.dto.response.ai.ChatMessageResponse;
import com.web.ap_sports.entity.ChatMessage;
import com.web.ap_sports.entity.Product;
import com.web.ap_sports.entity.ProductVariant;
import com.web.ap_sports.entity.User;
import com.web.ap_sports.repository.ChatMessageRepository;
import com.web.ap_sports.repository.ProductRepository;
import com.web.ap_sports.repository.ProductVariantRepository;
import com.web.ap_sports.search.HybridSearchEngineService;
import com.web.ap_sports.search.VietnameseTokenizer;
import com.web.ap_sports.service.ai.AiPromptSanitizer;
import com.web.ap_sports.service.ai.ContentModerationAiService;
import com.web.ap_sports.service.ai.GeminiRestClient;
import com.web.ap_sports.service.ai.SportsAdvisorService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.text.Normalizer;
import java.text.NumberFormat;
import java.util.*;
import java.util.concurrent.CompletableFuture;
import java.util.stream.Collectors;

/**
 * Triển khai nghiệp vụ cho Agent 1: AI Sports Advisor.
 * Tuân thủ nghiêm ngặt:
 * 1. Không tự ý đặt hàng hoặc thêm vào giỏ hàng giùm khách.
 * 2. Pre-filtering nén ngữ cảnh sản phẩm siêu gọn (~200 tokens).
 * 3. Ứng xử lịch sự, khéo léo bẻ lái khi khách hỏi ngoài lề hoặc đùa giỡn.
 * 4. Đồng bộ tin nhắn vào bảng chat_messages (sender = user / bot).
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class SportsAdvisorServiceImpl implements SportsAdvisorService {

    private final GeminiRestClient geminiRestClient;
    private final AiPromptSanitizer promptSanitizer;
    private final ProductRepository productRepository;
    private final ProductVariantRepository productVariantRepository;
    private final ChatMessageRepository chatMessageRepository;
    private final ObjectMapper objectMapper;
    private final ContentModerationAiService contentModerationAiService;
    private final HybridSearchEngineService hybridSearchEngineService;
    private final TransactionTemplate transactionTemplate;

    private static final Locale VI_LOCALE = new Locale("vi", "VN");

    private record AdvisorDbContext(
            List<ChatMessage> recentMessages,
            List<Product> allInStockProducts,
            Optional<Product> directProduct,
            Map<Long, List<ProductVariant>> variantMap
    ) {}

    @Override
    public AiSportsAdvisorResponse advise(AiSportsAdvisorRequest request, User currentUser) {
        // 1. Làm sạch prompt đầu vào, chống injection và che giấu PII
        String cleanQuestion = promptSanitizer.sanitizeUserPrompt(request.getQuestion(), 400);
        if (cleanQuestion.isBlank()) {
            return AiSportsAdvisorResponse.builder()
                    .reply("Dạ em chào anh/chị! Em có thể hỗ trợ anh/chị tư vấn chọn size giày, quần áo thể thao hay dụng cụ tập luyện nào hôm nay ạ?")
                    .suggestedProducts(Collections.emptyList())
                    .build();
        }

        boolean hasActiveSlug = request.getActiveProductSlug() != null && !request.getActiveProductSlug().isBlank();

        // 1.1 Chạy song song Kiểm duyệt nội dung & Bóc tách ý định tìm kiếm bằng model flash-lite (timeout ngắn 4s)
        CompletableFuture<ContentModerationAiService.ModerationResult> modFuture =
                CompletableFuture.supplyAsync(() -> contentModerationAiService.moderate(cleanQuestion));
        CompletableFuture<SearchIntent> intentFuture = hasActiveSlug
                ? CompletableFuture.completedFuture(new SearchIntent(null, ""))
                : CompletableFuture.supplyAsync(() -> analyzeSearchIntent(cleanQuestion));

        ContentModerationAiService.ModerationResult modResult = modFuture.join();
        if (modResult.isViolation()) {
            String warningReply = "Dạ AP Sports xin phép từ chối phản hồi do câu hỏi có chứa nội dung vi phạm tiêu chuẩn cộng đồng ("
                    + modResult.reason() + "). Vui lòng sử dụng ngôn từ lịch sự để được trợ lý hỗ trợ tốt nhất ạ!";
            transactionTemplate.executeWithoutResult(status -> {
                saveChatMessage(cleanQuestion, ChatMessage.ChatSender.user, currentUser, request.getGuestToken(), null,
                        true, modResult.reason(), modResult.maskedContent());
                saveChatMessage(warningReply, ChatMessage.ChatSender.bot, currentUser, request.getGuestToken(),
                        Collections.emptyList(), false, null, null);
            });
            return AiSportsAdvisorResponse.builder()
                    .reply(warningReply)
                    .suggestedProducts(Collections.emptyList())
                    .build();
        }

        // 2. Pha đọc DB ngắn (Transaction Read-Only) để nạp lịch sử, sản phẩm (kèm categories) và biến thể,
        //    sau đó giải phóng ngay DB Connection trước khi gọi HTTP ra Gemini API (tránh HikariCP Connection Leak)
        AdvisorDbContext dbContext = transactionTemplate.execute(status -> {
            status.setRollbackOnly();
            List<ChatMessage> recentDbMessages;
            if (currentUser != null) {
                recentDbMessages = chatMessageRepository.findRecentMessagesByUserId(currentUser.getId(),
                        PageRequest.of(0, 6));
            } else if (request.getGuestToken() != null && !request.getGuestToken().isBlank()) {
                recentDbMessages = chatMessageRepository.findRecentMessagesByGuestToken(request.getGuestToken().trim(),
                        PageRequest.of(0, 6));
            } else {
                recentDbMessages = Collections.emptyList();
            }

            List<Product> allInStock = productRepository.findAllInStockProductsWithCategories();
            Optional<Product> directProd = hasActiveSlug
                    ? productRepository.findBySlug(request.getActiveProductSlug().trim())
                    : Optional.empty();

            List<Long> productIds = new ArrayList<>();
            if (allInStock != null) {
                allInStock.stream().map(Product::getId).filter(Objects::nonNull).forEach(productIds::add);
            }
            directProd.map(Product::getId).filter(id -> !productIds.contains(id)).ifPresent(productIds::add);

            Map<Long, List<ProductVariant>> variantsByProduct = Collections.emptyMap();
            if (!productIds.isEmpty()) {
                List<ProductVariant> allVariants = productVariantRepository.findByProductIdIn(productIds);
                if (allVariants != null) {
                    variantsByProduct = allVariants.stream()
                            .filter(v -> v.getProduct() != null && v.getProduct().getId() != null)
                            .collect(Collectors.groupingBy(v -> v.getProduct().getId()));
                }
            }

            return new AdvisorDbContext(recentDbMessages, allInStock, directProd, variantsByProduct);
        });

        List<ChatMessage> recentDbMessages = dbContext != null ? dbContext.recentMessages() : Collections.emptyList();
        List<Product> allInStockProducts = dbContext != null && dbContext.allInStockProducts() != null
                ? dbContext.allInStockProducts() : Collections.emptyList();
        Optional<Product> directProduct = dbContext != null ? dbContext.directProduct() : Optional.empty();
        Map<Long, List<ProductVariant>> variantMap = dbContext != null ? dbContext.variantMap() : Collections.emptyMap();

        // Đảo ngược lại theo thứ tự thời gian tăng dần để gửi lên Gemini
        List<ChatMessage> chronologicalMessages = new ArrayList<>(recentDbMessages);
        Collections.reverse(chronologicalMessages);

        List<GeminiRestClient.GeminiMessage> geminiMessages = new ArrayList<>();
        for (ChatMessage msg : chronologicalMessages) {
            String role = (msg.getSender() == ChatMessage.ChatSender.bot) ? "model" : "user";
            geminiMessages.add(new GeminiRestClient.GeminiMessage(role, msg.getMessage()));
        }

        // Thêm câu hỏi hiện tại vào danh sách hội thoại
        geminiMessages.add(new GeminiRestClient.GeminiMessage("user", cleanQuestion));

        // 3. Pre-filtering dữ liệu sản phẩm trên bộ nhớ (0 truy vấn DB bổ sung)
        SearchIntent intent = intentFuture.join();
        List<Product> relevantProducts = preFilterProducts(cleanQuestion, directProduct, intent,
                allInStockProducts, variantMap);
        log.info("AI Context Products ({}/{} in_stock): {}",
                relevantProducts.size(),
                allInStockProducts.size(),
                relevantProducts.stream().map(Product::getName).toList());
        String productContextJson = buildCompactProductContext(relevantProducts, variantMap);

        // 4. Xây dựng System Prompt với ranh giới an toàn nghiêm ngặt
        String systemInstruction = buildSystemInstruction(productContextJson);

        // 5. Gọi Gemini Flash API ngoài Transaction (nhiệt độ 0.4 để câu trả lời sinh động nhưng chuẩn xác)
        String rawReply = geminiRestClient.generateChatContent(systemInstruction, geminiMessages, 0.4, 2048);

        // Loại bỏ hoàn toàn ký tự ** (in đậm markdown) và chuyển đổi [Tên](/link) thành Tên thuần để tránh rối mắt
        String cleanReply = (rawReply != null) ? rawReply : "";
        cleanReply = cleanReply.replaceAll("\\[([^\\]]+)\\]\\([^\\)]+\\)", "$1");
        cleanReply = cleanReply.replace("**", "").trim();

        // 6. Tạo danh sách SuggestedProduct để Client render thẻ sản phẩm trực quan bên dưới
        List<AiSportsAdvisorResponse.SuggestedProduct> suggestedProducts = extractSuggestedProducts(relevantProducts,
                allInStockProducts, cleanReply, cleanQuestion);

        // 7. Pha ghi DB ngắn (Atomic Transaction) lưu cặp tin nhắn user + bot vào chat_messages
        final String finalReply = cleanReply;
        transactionTemplate.executeWithoutResult(status -> {
            saveChatMessage(cleanQuestion, ChatMessage.ChatSender.user, currentUser, request.getGuestToken(), null, false,
                    null, null);
            saveChatMessage(finalReply, ChatMessage.ChatSender.bot, currentUser, request.getGuestToken(), suggestedProducts,
                    false, null, null);
        });

        return AiSportsAdvisorResponse.builder()
                .reply(cleanReply)
                .suggestedProducts(suggestedProducts)
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    public List<ChatMessageResponse> getChatHistory(User currentUser, String guestToken) {
        List<ChatMessage> entities;
        if (currentUser != null) {
            entities = chatMessageRepository.findByUserIdOrderByCreatedAtAsc(currentUser.getId());
        } else if (guestToken != null && !guestToken.isBlank()) {
            entities = chatMessageRepository.findByGuestTokenOrderByCreatedAtAsc(guestToken.trim());
        } else {
            return Collections.emptyList();
        }

        return entities.stream().map(this::toChatMessageResponse).toList();
    }

    private ChatMessageResponse toChatMessageResponse(ChatMessage entity) {
        List<AiSportsAdvisorResponse.SuggestedProduct> products = null;
        if (entity.getSuggestedProductsJson() != null && !entity.getSuggestedProductsJson().isBlank()) {
            try {
                products = objectMapper.readValue(
                        entity.getSuggestedProductsJson(),
                        objectMapper.getTypeFactory().constructCollectionType(List.class,
                                AiSportsAdvisorResponse.SuggestedProduct.class));
            } catch (Exception e) {
                log.warn("Không thể parse suggestedProductsJson cho message id {}: {}", entity.getId(), e.getMessage());
            }
        }
        String displayMessage = entity.isViolation() && entity.getMaskedContent() != null
                ? entity.getMaskedContent()
                : entity.getMessage();

        return ChatMessageResponse.builder()
                .id(entity.getId())
                .sender(entity.getSender() != null ? entity.getSender().name() : "bot")
                .message(displayMessage)
                .isRead(entity.isRead())
                .isViolation(entity.isViolation())
                .violationReason(entity.getViolationReason())
                .createdAt(entity.getCreatedAt())
                .suggestedProducts(products)
                .build();
    }

    /**
     * Lọc thông minh sản phẩm liên quan sử dụng mô hình kết hợp (Hybrid AI Search):
     * 1. Nếu người dùng đang xem trang chi tiết một sản phẩm (activeProductSlug):
     * ưu tiên trực tiếp sản phẩm đó.
     * 2. Mở rộng từ khóa & ý định ngữ nghĩa bằng Gemini siêu nhẹ (Query Expansion):
     * Ví dụ: "in tên CR7" -> "áo bóng đá bồ đào nha ronaldo portugal thi đấu"
     * 3. Thực thi Hybrid Search Engine (TF-IDF Vector Space Model + Structured
     * Attribute Matching):
     * Chấm điểm độ trùng khớp tên sản phẩm, danh mục, màu sắc, size và mô tả.
     * 4. Chọn lọc Top 10 sản phẩm đạt điểm cao nhất để nén vào Context cho Gemini
     * (~450 tokens),
     * giúp AI phản hồi siêu nhanh, chuẩn xác 100% và không bị quá tải token.
     */
    private static final int MAX_AI_CONTEXT_PRODUCTS = 12;

    private static final Set<String> GENERIC_SEARCH_STOPWORDS = Set.copyOf(Arrays.asList(
            "ao", "quan", "bo", "do", "giay", "bong", "da", "vot", "balo", "gang", "tay",
            "the", "thao", "tap", "luyen", "thi", "dau", "san", "co", "nhan", "tao", "tu", "nhien",
            "doi", "tuyen", "quoc", "gia", "dtqg", "clb", "cau", "lac", "mau", "size", "cho",
            "nguoi", "moi", "nam", "nu", "chinh", "hang", "re", "tot", "nhat", "va", "hoac",
            "in", "ten", "so", "shop", "ban", "khong", "giup", "minh", "tui", "toi", "em",
            "anh", "chi", "muon", "can", "tim", "mua", "voi", "loai", "nao", "hop", "de",
            "cua", "cung", "nhu", "nay", "kia", "day", "vay", "nha", "nhe", "thi", "duoc",
            "la", "cac", "nhung", "mot", "hai", "ba", "cai", "chiec", "het", "nua"
    ));

    public record SearchIntent(String itemType, String searchKeywords) {}

    /**
     * Lọc thông minh sản phẩm liên quan sử dụng mô hình kết hợp AI Intent Extraction + Hybrid Search:
     * 1. Nếu người dùng đang xem trang chi tiết một sản phẩm (activeProductSlug): ưu tiên trực tiếp sản phẩm đó.
     * 2. Bóc tách ý định người dùng (Intent Extraction) ĐỘNG 100% bằng Gemini siêu nhẹ.
     * 3. Kết hợp Hybrid Search Engine + Bù khớp thực thể/viết tắt (vd: ĐTQG <-> Đội tuyển quốc gia, Brazil...)
     *    để không bị rớt sản phẩm đúng khi chuỗi từ khóa mở rộng dài.
     * 4. Trả tối đa 10 sản phẩm cân bằng theo từng nhóm mặt hàng (đủ dữ liệu cho Gemini chọn mà hầu như không tăng độ trễ).
     */
    private List<Product> preFilterProducts(
            String question,
            Optional<Product> directProduct,
            SearchIntent intent,
            List<Product> allInStock,
            Map<Long, List<ProductVariant>> variantMap
    ) {
        if (directProduct != null && directProduct.isPresent()) {
            return List.of(directProduct.get());
        }

        if (allInStock == null || allInStock.isEmpty()) {
            return Collections.emptyList();
        }

        // Bước 1: Mở rộng từ khóa từ kết quả phân tích ý định (đã chạy song song trước đó)
        String searchInput = (intent != null && intent.searchKeywords() != null && !intent.searchKeywords().isBlank())
                ? (question + " " + intent.searchKeywords()).trim()
                : question;

        // Bước 2: Tìm kiếm và xếp hạng bằng Hybrid Search Engine (TF-IDF + Attribute Scoring)
        List<Product> rankedProducts = hybridSearchEngineService.rankProducts(searchInput, allInStock, variantMap);

        // Bước 3: Bổ sung các sản phẩm khớp trực tiếp thực thể đặc trưng (vd: brazil, barcelona, kelme...) hoặc viết tắt (ĐTQG)
        //         nhằm khắc phục tình trạng bị loãng điểm khi query mở rộng dài trên 15-20 từ.
        List<Product> combinedCandidates = mergeEntityMatchedProducts(searchInput, rankedProducts, allInStock, variantMap);

        // Bước 4: Kiểm tra tính nhất quán ĐỘNG theo loại mặt hàng (Dynamic Item Type Check)
        if (intent != null && intent.itemType() != null && !intent.itemType().isBlank()) {
            List<String> candidateTypes = parseCandidateTypes(intent.itemType());
            if (!candidateTypes.isEmpty() && !isGenericGroupPhrase(candidateTypes)) {
                List<Product> strictlyFiltered = filterByCandidateTypes(combinedCandidates, candidateTypes);
                // Nếu khách hỏi 2+ loại mặt hàng (vd: "áo, giày"), phân bổ cân bằng để cả áo và giày đều được gửi lên Gemini
                if (candidateTypes.size() > 1 && !strictlyFiltered.isEmpty()) {
                    return balanceProductsByTypes(strictlyFiltered, candidateTypes, MAX_AI_CONTEXT_PRODUCTS);
                }
                // Trả về danh sách rỗng [] nếu kho không có đúng loại hàng khách tìm (tuyệt đối không mời sang món khác)
                return strictlyFiltered.stream().limit(MAX_AI_CONTEXT_PRODUCTS).toList();
            }
        }

        if (!combinedCandidates.isEmpty()) {
            return combinedCandidates.stream().limit(MAX_AI_CONTEXT_PRODUCTS).toList();
        }

        // Fallback: chỉ khi khách chào hỏi chung chung (không chỉ định item_type cụ thể và không khớp tìm kiếm)
        return allInStock.stream().limit(6).toList();
    }

    /**
     * Bổ sung các sản phẩm chứa thực thể đặc trưng (tên đội bóng, cầu thủ, hãng, mã...) hoặc viết tắt tương đương
     * mà có thể bị tụt điểm trong Hybrid Search do công thức chia đều tổng độ dài từ khóa mở rộng.
     */
    private List<Product> mergeEntityMatchedProducts(
            String searchInput,
            List<Product> rankedProducts,
            List<Product> allInStock,
            Map<Long, List<ProductVariant>> variantMap
    ) {
        String expandedQuery = expandCommonSportsAbbreviations(VietnameseTokenizer.normalizeText(searchInput));
        List<String> entityTokens = Arrays.stream(expandedQuery.split("\\s+"))
                .map(String::trim)
                .filter(token -> token.length() >= 3 && !GENERIC_SEARCH_STOPWORDS.contains(token))
                .distinct()
                .toList();

        List<Product> entityBoosted = new ArrayList<>();
        if (!entityTokens.isEmpty()) {
            Map<Long, Long> hitScores = new HashMap<>();
            for (Product product : allInStock) {
                String searchableText = buildExpandedProductSearchText(product, variantMap.get(product.getId()));
                long hitCount = entityTokens.stream().filter(searchableText::contains).count();
                if (hitCount > 0 && product.getId() != null) {
                    hitScores.put(product.getId(), hitCount);
                    entityBoosted.add(product);
                }
            }
            // Sản phẩm khớp nhiều thực thể hơn xếp lên trước
            entityBoosted.sort((a, b) -> Long.compare(
                    hitScores.getOrDefault(b.getId(), 0L),
                    hitScores.getOrDefault(a.getId(), 0L)
            ));
        }

        LinkedHashMap<Long, Product> merged = new LinkedHashMap<>();
        for (Product p : entityBoosted) {
            if (p.getId() != null) {
                merged.putIfAbsent(p.getId(), p);
            }
        }
        if (rankedProducts != null) {
            for (Product p : rankedProducts) {
                if (p.getId() != null) {
                    merged.putIfAbsent(p.getId(), p);
                }
            }
        }
        return new ArrayList<>(merged.values());
    }

    private String buildExpandedProductSearchText(Product product, List<ProductVariant> variants) {
        StringBuilder sb = new StringBuilder();
        if (product.getName() != null) sb.append(product.getName()).append(' ');
        if (product.getCategory() != null && product.getCategory().getName() != null) {
            sb.append(product.getCategory().getName()).append(' ');
        }
        if (product.getCategories() != null) {
            for (com.web.ap_sports.entity.Category c : product.getCategories()) {
                if (c != null && c.getName() != null) sb.append(c.getName()).append(' ');
            }
        }
        if (product.getSpecifications() != null) sb.append(product.getSpecifications()).append(' ');
        if (variants != null) {
            for (ProductVariant v : variants) {
                if (v.getColor() != null) sb.append(v.getColor()).append(' ');
                if (v.getAttributes() != null) sb.append(v.getAttributes()).append(' ');
            }
        }
        return expandCommonSportsAbbreviations(VietnameseTokenizer.normalizeText(sb.toString()));
    }

    private String expandCommonSportsAbbreviations(String normalized) {
        if (normalized == null || normalized.isBlank()) {
            return "";
        }
        return (" " + normalized + " ")
                .replace(" dtqg ", " dtqg doi tuyen quoc gia ")
                .replace(" clb ", " clb cau lac bo ")
                .replace(" bdd ", " bong da ")
                .trim();
    }

    private List<String> parseCandidateTypes(String itemType) {
        if (itemType == null || itemType.isBlank()) {
            return Collections.emptyList();
        }
        return Arrays.stream(itemType.split("[,/|]"))
                .map(s -> VietnameseTokenizer.normalizeText(s).trim())
                .filter(s -> !s.isBlank())
                .distinct()
                .toList();
    }

    private boolean isGenericGroupPhrase(List<String> candidateTypes) {
        if (candidateTypes.size() != 1) {
            return false;
        }
        List<String> genericGroupPrefixes = List.of(
                "trang thiet bi", "thiet bi", "dung cu", "do tap", "do the thao",
                "do dung", "trang phuc", "phu kien", "san pham", "mat hang",
                "combo", "bo do", "bo dung cu", "bo trang bi"
        );
        return genericGroupPrefixes.stream().anyMatch(candidateTypes.get(0)::startsWith);
    }

    private List<Product> filterByCandidateTypes(List<Product> products, List<String> candidateTypes) {
        if (products == null || products.isEmpty()) {
            return Collections.emptyList();
        }
        return products.stream()
                .filter(p -> candidateTypes.stream().anyMatch(type -> matchesProductType(p, type)))
                .toList();
    }

    /**
     * Phân bổ đều sản phẩm theo từng loại mặt hàng khách hỏi (vd: hỏi cả "áo" và "giày")
     * để danh sách gửi lên Gemini có đủ cả áo lẫn giày thay vì bị một nhóm chiếm hết slot.
     */
    private List<Product> balanceProductsByTypes(List<Product> filtered, List<String> candidateTypes, int limit) {
        List<List<Product>> buckets = new ArrayList<>();
        for (String type : candidateTypes) {
            List<Product> matched = filtered.stream()
                    .filter(p -> matchesProductType(p, type))
                    .toList();
            if (!matched.isEmpty()) {
                buckets.add(matched);
            }
        }
        if (buckets.isEmpty()) {
            return filtered.stream().limit(limit).toList();
        }
        LinkedHashMap<Long, Product> balanced = new LinkedHashMap<>();
        int index = 0;
        boolean addedAny;
        do {
            addedAny = false;
            for (List<Product> bucket : buckets) {
                if (index < bucket.size()) {
                    Product p = bucket.get(index);
                    if (p.getId() != null) {
                        balanced.putIfAbsent(p.getId(), p);
                    }
                    addedAny = true;
                    if (balanced.size() >= limit) {
                        break;
                    }
                }
            }
            index++;
        } while (addedAny && balanced.size() < limit);
        return new ArrayList<>(balanced.values());
    }

    private static final Set<String> CORE_SPORTSWEAR_PREFIXES = Set.of(
            "ao", "giay", "quan", "vot", "balo", "gang", "vo", "tat"
    );

    private boolean matchesProductType(Product p, String normalizedType) {
        if (matchesTextByType(p.getName(), normalizedType)) {
            return true;
        }
        if (p.getCategory() != null && matchesTextByType(p.getCategory().getName(), normalizedType)) {
            return true;
        }
        if (p.getCategories() != null) {
            for (com.web.ap_sports.entity.Category c : p.getCategories()) {
                if (c != null && matchesTextByType(c.getName(), normalizedType)) {
                    return true;
                }
            }
        }
        return false;
    }

    private boolean matchesTextByType(String rawText, String normalizedType) {
        if (rawText == null || rawText.isBlank() || normalizedType == null || normalizedType.isBlank()) {
            return false;
        }
        String normText = VietnameseTokenizer.normalizeText(rawText);
        if (normText.contains(normalizedType)) {
            return true;
        }
        // Nếu AI trả cụm ghép như "ao dau", "ao thi dau", "ao the thao", "giay da bong" -> đối chiếu theo từ gốc đứng đầu ("ao", "giay"...) theo ranh giới từ
        int spaceIdx = normalizedType.indexOf(' ');
        if (spaceIdx > 0) {
            String headWord = normalizedType.substring(0, spaceIdx);
            if (CORE_SPORTSWEAR_PREFIXES.contains(headWord)) {
                return (" " + normText + " ").contains(" " + headWord + " ");
            }
        }
        return false;
    }

    /**
     * Mở rộng ngữ nghĩa và bóc tách loại mặt hàng ĐỘNG bằng Gemini siêu nhẹ (~100-150ms).
     * Trả về JSON: {"item_type": "...", "search_keywords": "..."}
     * - item_type: loại trang bị cụ thể mà khách hỏi (ví dụ: "giày", "áo", "quần", "vợt", "bóng", "bình nước", "thảm", "balo"...).
     *   Nếu khách không hỏi đích danh loại mặt hàng (hỏi chung chung hoặc hỏi nhiều món theo môn thể thao), item_type sẽ là null.
     * - search_keywords: các từ khóa mở rộng về môn thể thao, CLB, ĐTQG, cầu thủ.
     */
    private SearchIntent analyzeSearchIntent(String userQuestion) {
        if (userQuestion == null || userQuestion.isBlank()) {
            return new SearchIntent(null, "");
        }
        String prompt = """
                Bạn là bộ máy phân tích ý định tìm kiếm sản phẩm thể thao (Sports Search Intent Engine).
                Nhiệm vụ: Phân tích câu hỏi của khách hàng và trích xuất đúng một JSON duy nhất có 2 trường:
                1. "item_type": Loại mặt hàng/trang bị cụ thể mà khách hàng đang tìm (1-2 từ/món, phân cách bằng dấu phẩy nếu khách hỏi 2-4 món cụ thể).
                   Ví dụ: "giày", "áo", "quần", "vợt", "bóng", "bình nước", "thảm", "balo", "găng tay", "vớ", "bó gối", "ván trượt, gậy golf", "áo, quần, giày".
                   CHỈ để null khi khách chào hỏi chung chung hoặc hỏi khái quát không nêu tên mặt hàng cụ thể (vd: "tư vấn đồ cho người mới tập", "shop bán những gì").
                2. "search_keywords": Chuỗi từ khóa mở rộng chuẩn xác nhất để tìm kiếm sản phẩm trong kho (bao gồm môn thể thao, tên đội tuyển, CLB, cầu thủ, đặc tính).
                   Nếu câu hỏi nhắc đến cầu thủ, hãy suy luận đúng Đội tuyển quốc gia và CLB họ từng thi đấu (kể cả tên viết tắt ĐTQG/CLB nếu phổ biến).

                Quy tắc:
                - Chỉ trả về một JSON duy nhất dạng: {"item_type": "...", "search_keywords": "..."}
                - Không thêm bất kỳ giải thích, lời chào hay định dạng markdown nào ngoài JSON.

                Ví dụ:
                - "Chân bè thì mang giày đá bóng nào" -> {"item_type": "giày", "search_keywords": "giày đá bóng cỏ nhân tạo tf chân bè"}
                - "in tên Ronaldinho" -> {"item_type": "áo", "search_keywords": "áo bóng đá đội tuyển dtqg brazil barcelona ac milan psg ronaldinho"}
                - "có bình nước tập gym không" -> {"item_type": "bình nước", "search_keywords": "bình nước tập gym thể thao"}
                - "Shop có bán ván trượt skateboard hoặc gậy đánh golf không" -> {"item_type": "ván trượt, skateboard, gậy đánh golf, golf", "search_keywords": "ván trượt skateboard gậy đánh golf"}
                - "bộ đồ đá bóng và đôi giày sân cỏ nhân tạo" -> {"item_type": "áo, quần, bộ đồ, giày", "search_keywords": "áo quần bộ đồ đá bóng giày cỏ nhân tạo tf"}
                - "tư vấn cho người mới tập" -> {"item_type": null, "search_keywords": "đồ tập thể thao tập luyện"}

                Câu hỏi của khách: "%s"
                """.formatted(userQuestion);

        try {
            String rawJson = geminiRestClient.generateFastContent(null, prompt, 0.1, 220);
            if (rawJson != null && !rawJson.isBlank() && !rawJson.startsWith("Hệ thống") && !rawJson.startsWith("Tính năng")) {
                String cleanJson = rawJson.replaceAll("```json", "").replaceAll("```", "").trim();
                JsonNode root = objectMapper.readTree(cleanJson);
                String itemType = (root.has("item_type") && !root.get("item_type").isNull())
                        ? root.get("item_type").asText(null) : null;
                if ("null".equalsIgnoreCase(itemType) || (itemType != null && itemType.isBlank())) {
                    itemType = null;
                }
                String searchKeywords = (root.has("search_keywords") && !root.get("search_keywords").isNull())
                        ? root.get("search_keywords").asText(userQuestion) : userQuestion;
                searchKeywords = enrichSearchAliases(searchKeywords);

                log.info("AI Search Intent [AI]: question='{}' -> itemType='{}', keywords='{}'",
                        userQuestion, itemType, searchKeywords);
                return new SearchIntent(itemType, searchKeywords);
            }
        } catch (Exception e) {
            log.warn("Không thể bóc tách Search Intent bằng AI (chuyển fallback cục bộ): {}", e.getMessage());
        }
        SearchIntent fallbackIntent = buildLocalFallbackIntent(userQuestion);
        log.info("AI Search Intent [Fallback]: question='{}' -> itemType='{}', keywords='{}'",
                userQuestion, fallbackIntent.itemType(), fallbackIntent.searchKeywords());
        return fallbackIntent;
    }

    /**
     * Bổ sung biến thể viết tắt / lỗi gõ phổ biến trong tên sản phẩm CSDL (vd: real madrid <-> real marid).
     */
    private String enrichSearchAliases(String keywords) {
        if (keywords == null || keywords.isBlank()) {
            return "";
        }
        String lower = VietnameseTokenizer.normalizeText(keywords);
        StringBuilder enriched = new StringBuilder(keywords.trim());
        if (lower.contains("real madrid") && !lower.contains("marid")) {
            enriched.append(" real marid");
        }
        if (lower.contains("doi tuyen") && !lower.contains("dtqg")) {
            enriched.append(" dtqg");
        }
        return enriched.toString().trim();
    }

    /**
     * Dự phòng cục bộ (<1ms) khi kênh Flash Lite bị timeout hoặc giới hạn tần suất (RPM),
     * đảm bảo không làm rớt loại mặt hàng (áo, giày...) hay từ khóa đội bóng của cầu thủ nổi tiếng.
     */
    private SearchIntent buildLocalFallbackIntent(String userQuestion) {
        String norm = VietnameseTokenizer.normalizeText(userQuestion);
        String padded = " " + norm + " ";

        List<String> detectedTypes = new ArrayList<>();
        if (padded.contains(" ao ")) detectedTypes.add("áo");
        if (padded.contains(" giay ")) detectedTypes.add("giày");
        if (padded.contains(" quan ")) detectedTypes.add("quần");
        if (padded.contains(" vot ")) detectedTypes.add("vợt");
        if (padded.contains(" balo ")) detectedTypes.add("balo");
        if (padded.contains(" gang tay ")) detectedTypes.add("găng tay");
        if (padded.contains(" van truot ") || padded.contains(" skateboard ")) detectedTypes.add("ván trượt, skateboard");
        if (padded.contains(" gay danh golf ") || padded.contains(" golf ")) detectedTypes.add("gậy đánh golf, golf");

        StringBuilder keywords = new StringBuilder(userQuestion);
        if (padded.contains(" cr7 ") || padded.contains(" ronaldo ")) {
            keywords.append(" bo dao nha real madrid real marid juventus mu al nassr");
        }
        if (padded.contains(" messi ")) {
            keywords.append(" argentina barcelona psg inter miami");
        }
        if (padded.contains(" ronaldinho ")) {
            keywords.append(" brazil dtqg barcelona ac milan psg");
        }
        if (padded.contains(" neymar ")) {
            keywords.append(" brazil dtqg barcelona psg");
        }
        if (padded.contains(" mbappe ")) {
            keywords.append(" phap real madrid real marid psg");
        }

        String itemType = detectedTypes.isEmpty() ? null : String.join(", ", detectedTypes);
        return new SearchIntent(itemType, keywords.toString().trim());
    }

    /**
     * Nén danh sách sản phẩm thành định dạng JSON Micro Context siêu gọn (~150-250
     * tokens)
     */
    private String buildCompactProductContext(List<Product> products, Map<Long, List<ProductVariant>> variantMap) {
        if (products.isEmpty()) {
            return "[]";
        }

        NumberFormat currencyFormat = NumberFormat.getCurrencyInstance(VI_LOCALE);
        List<Map<String, Object>> compactList = new ArrayList<>();

        for (Product p : products) {
            Map<String, Object> map = new LinkedHashMap<>();
            // Chuẩn hóa NFC để tránh chuỗi NFD trong CSDL (vd: A\u0301o bo\u0301ng đa\u0301) làm AI hoặc bộ khớp tên bị lệch mã ký tự
            String nfcName = p.getName() != null ? Normalizer.normalize(p.getName(), Normalizer.Form.NFC) : "";
            map.put("name", nfcName);
            map.put("slug", p.getSlug());
            map.put("price", currencyFormat.format(p.getPrice()));
            map.put("link", "/products/" + p.getSlug());

            // Tái sử dụng variantMap đã nạp sẵn để loại bỏ hoàn toàn N+1 query (bao gồm cả size và attributes động)
            Set<String> sizes = new LinkedHashSet<>();
            Set<String> variantAttributes = new LinkedHashSet<>();
            List<ProductVariant> variants = variantMap != null ? variantMap.get(p.getId()) : null;
            if (variants != null) {
                for (ProductVariant v : variants) {
                    if (v.getStockQuantity() != null && v.getStockQuantity() > 0) {
                        if (v.getSize() != null && !v.getSize().isBlank()) {
                            sizes.add(v.getSize());
                        }
                        if (v.getAttributes() != null && !v.getAttributes().isBlank()) {
                            variantAttributes.add(v.getAttributes().trim());
                        }
                    }
                }
            }
            if (!sizes.isEmpty()) {
                map.put("available_sizes", sizes);
            }
            if (!variantAttributes.isEmpty()) {
                map.put("available_variants", variantAttributes);
            }
            compactList.add(map);
        }

        try {
            return objectMapper.writeValueAsString(compactList);
        } catch (Exception e) {
            return "[]";
        }
    }

    /**
     * Xây dựng System Instruction chuẩn xác với Guardrails an toàn tuyệt đối
     */
    private String buildSystemInstruction(String productContextJson) {
        return """
                                Bạn là Trợ lý AI Chuyên gia Tư vấn Thể thao của cửa hàng AP Sports.
                                Bạn xưng 'em' và gọi khách hàng là 'anh/chị' với thái độ lịch sự, năng động, nhiệt tình, chuẩn phong cách thể thao.

                                ⛔ CÁC NGUYÊN TẮC BẢO MẬT & TRÌNH BÀY BẮT BUỘC (QUAN TRỌNG NHẤT):
                                1. BẠN TUYỆT ĐỐI KHÔNG CÓ THẨM QUYỀN ĐẶT HÀNG GIÙM HOẶC THÊM SẢN PHẨM VÀO GIỎ HÀNG GIÚP KHÁCH HÀNG.
                                2. Khi khách hàng bảo "đặt hàng giúp tôi", "thêm vào giỏ giùm tôi", bạn PHẢI TỪ CHỐI LỊCH SỰ:
                                   "Dạ em là Trợ lý tư vấn thể thao AP Sports, em chỉ hỗ trợ tư vấn chọn đồ chuẩn. Anh/chị xem thẻ sản phẩm ở ngay bên dưới khung chat để chọn size và tự bấm 'Thêm vào giỏ hàng' giúp em nhé!"
                                3. TUYỆT ĐỐI KHÔNG CHÈN ĐƯỜNG LINK HAY CÚ PHÁP MARKDOWN [Tên](/products/...) HOẶC URL VÀO VĂN BẢN. Chỉ cần nhắc tên sản phẩm tự nhiên trong câu nói, vì hệ thống giao diện sẽ tự động hiển thị Thẻ Sản Phẩm trực quan có link và nút bấm ngay dưới tin nhắn của bạn.
                                4. TUYỆT ĐỐI KHÔNG SỬ DỤNG KÝ TỰ SAO ĐÔI ** ĐỂ IN ĐẬM (ví dụ: không viết **size L**, không viết **1m75**, không viết **Giá:**). Hãy viết văn tự nhiên, mộc mạc, ngắt dòng gạch đầu dòng rõ ràng, độ dài từ 2 đến 3 đoạn văn ngắn gọn, dễ đọc và không gây rối mắt.

                                💡 QUY TẮC ỨNG XỬ KHI KHÁCH HỎI NGOÀI LỀ HOẶC TRÊU ĐÙA:
                                - Nếu khách hỏi trêu đùa, chuyện phiếm ("shop có người yêu chưa", "buồn quá nói chuyện đi"): Phản hồi vui vẻ, lịch sự, thân thiện và khéo léo bẻ lái về việc tập luyện thể thao (Ví dụ: "Hôm nay anh/chị có dự định tập gym hay chạy bộ gì không để em tư vấn đồ tập siêu thoáng mát nè!").
                                - Nếu khách hỏi bài tập, viết code, chính trị, chuyện ngoài luồng: Cảm ơn lịch sự và nói rõ em chỉ chuyên sâu về giày thể thao, vợt, trang bị tập luyện tại AP Sports.
                                - Nếu khách bức xúc khiếu nại, phản ánh bảo hành/giao hàng: Hướng dẫn lịch sự: "Dạ AP Sports rất tiếc nếu đã làm anh/chị phiền lòng. Nếu mình đang gặp vấn đề về đơn hàng, bảo hành hoặc khiếu nại sản phẩm, anh/chị vui lòng bấm vào mục 'Hỗ trợ trực tuyến' (kênh Live Chat với nhân viên) hoặc liên hệ trực tiếp hotline CSKH của shop để được các bạn chuyên viên hỗ trợ kiểm tra và xử lý tận tình cho mình nhé ạ!"

                                QUY TẮC ĐÚNG LOẠI MẶT HÀNG (PRODUCT TYPE MATCH) & XỬ LÝ KHI SHOP KHÔNG CÓ HÀNG:
                                - Nếu khách hỏi tìm một loại mặt hàng cụ thể (ví dụ: hỏi Giày, hỏi Vợt, hỏi Balo...) mà trong danh sách sản phẩm hiện có của shop KHÔNG CÓ đúng loại mặt hàng đó (danh sách là [] hoặc chỉ có Quả bóng, Áo đấu):
                                  + AI PHẢI THÀNH THẬT thông báo: "Dạ hiện tại shop chưa kinh doanh (hoặc đang tạm hết) mặt hàng [Giày/Vợt] ạ!"
                                  + TUYỆT ĐỐI KHÔNG BẺ LÁI sang chào mời một loại mặt hàng khác một cách gượng ép (khách hỏi giày tuyệt đối không mời mua quả bóng, áo hay vợt).
                                  + TUYỆT ĐỐI KHÔNG NÓI các câu lách mời sang món khác (cấm nói "Nếu anh/chị vẫn yêu thích thiết kế...", "Anh/chị có thể tham khảo thẻ sản phẩm bên dưới...", hay mời mua bóng/áo/giày thay thế) khi shop không có đúng mặt hàng khách cần!
                                  + Hãy tập trung tư vấn kiến thức kỹ thuật chuyên môn hữu ích cho khách (ví dụ: cách chọn form giày cho chân bè, cách chọn size) rồi kết thúc câu trả lời một cách lịch sự, thân thiện.
                                📦 DANH SÁCH SẢN PHẨM THAM KHẢO HIỆN CÓ CỦA SHOP (Nguồn sự thật hiện tại - luôn ưu tiên danh sách này hơn nội dung các tin nhắn cũ trong lịch sử; tối đa 12 món đã lọc sơ bộ, chỉ chọn các món KHỚP NHẤT với nhu cầu khách):
                                %s

                                HƯỚNG DẪN TƯ VẤN KỸ THUẬT:
                                - Chiều cao & cân nặng: Quần áo nam form Á Đông: <1m65 55kg (M), 1m65-1m72 65kg (L), 1m72-1m78 75kg (XL), >1m78 >80kg (XXL).
                                - Giày bóng đá/chạy bộ: Nếu mu bàn chân dày hoặc bè ngang, khuyên tăng 0.5 đến 1 size so với giày thường; sân cỏ nhân tạo mưa ướt nên dùng đinh TF cao su mềm bám sân.
                                - Tư vấn in tên, số áo cầu thủ và áo thi đấu thể thao:
                                  + BẢO TOÀN KIẾN THỨC BÓNG ĐÁ: Mỗi cầu thủ chỉ gắn liền với Đội tuyển quốc gia (theo quốc tịch) và các Câu lạc bộ họ THỰC SỰ từng thi đấu chính thức trong sự nghiệp. Tuyệt đối không gán ghép sai lệch một cầu thủ vào đội bóng họ chưa từng khoác áo.
                                    (Lưu ý: Các trường hợp sau đây CHỈ LÀ VÍ DỤ MINH HỌA để bạn hiểu nguyên tắc, hãy áp dụng tư duy chuẩn xác này cho MỌI cầu thủ trên thế giới):
                                    * Ví dụ như: Ronaldinho chỉ gắn liền với ĐT Brazil và các CLB như Barcelona, AC Milan, PSG... chứ không thi đấu cho ĐT Bồ Đào Nha hay CLB Juventus.
                                    * Ví dụ như: Cristiano Ronaldo (CR7) chỉ gắn với ĐT Bồ Đào Nha, MU, Real Madrid, Juventus, Al Nassr... chứ không thi đấu cho ĐT Brazil hay Barcelona.
                                    * Ví dụ như: Lionel Messi chỉ gắn với ĐT Argentina, Barcelona, PSG, Inter Miami... chứ không thi đấu cho ĐT Brazil hay Real Madrid.
                                    * Ví dụ như: Luka Modric gắn với ĐT Croatia, Kevin De Bruyne gắn với ĐT Bỉ và Man City, Son Heung-min gắn với ĐT Hàn Quốc và Tottenham...
                                  + NGUYÊN TẮC GỢI Ý ÁO KHI KHÁCH HỎI CẦU THỦ CỤ THỂ:
                                    * BẮT BUỘC chỉ gợi ý mẫu áo của ĐÚNG Đội tuyển quốc gia hoặc ĐÚNG CLB mà cầu thủ đó từng thi đấu chính thức.
                                    * Nếu trong danh sách sản phẩm trên có NHIỀU mẫu áo đúng với cầu thủ đó (ví dụ CR7 có cả ĐT Bồ Đào Nha, CLB Real Madrid/REAL MARID, CLB Juventus, MU...), HÃY LIỆT KÊ ĐẦY ĐỦ TẤT CẢ các mẫu áo khớp đó cho khách chọn (không được tự ý bỏ sót mẫu nào có trong danh sách; nhận diện cả tên viết thiếu ký tự nhẹ như REAL MARID = Real Madrid và giữ nguyên tên sản phẩm khi gợi ý).
                                    * Nếu trong danh sách sản phẩm trên chỉ có 1 mẫu áo đúng với cầu thủ đó (ví dụ chỉ có Áo Brazil cho Ronaldinho), thì CHỈ ĐƯỢC GỢI Ý DUY NHẤT mẫu áo đúng đó, TUYỆT ĐỐI KHÔNG gợi ý thêm các áo khác có trong danh sách (như áo Juventus hay áo Bồ Đào Nha) chỉ để cố bán thêm hàng.
                                    * Nếu trong danh sách sản phẩm hiện tại HOÀN TOÀN KHÔNG CÓ mẫu áo nào thuộc các đội bóng mà cầu thủ đó từng thi đấu: Bạn PHẢI THÀNH THẬT giải thích rằng shop hiện chưa có sẵn mẫu áo của các đội bóng mà cầu thủ đó từng khoác áo, TUYỆT ĐỐI KHÔNG tư vấn hay gợi ý lách sang mẫu áo của một đội bóng khác (kể cả câu "nếu anh/chị thích thiết kế của áo khác để tự in tên riêng..." cũng BỊ CẤM).
                                  + Giải thích rõ các mẫu áo đấu thun thể thao chuyên dụng của shop có bề mặt vải dệt kim cao cấp, co giãn, thoáng khí và rất thích hợp để in nhiệt tên và số áo sắc nét, bền màu, không bong tróc khi thi đấu.
                                """
                .formatted(productContextJson);
    }

    private void saveChatMessage(
            String message,
            ChatMessage.ChatSender sender,
            User user,
            String guestToken,
            List<AiSportsAdvisorResponse.SuggestedProduct> suggestedProducts,
            boolean isViolation,
            String violationReason,
            String maskedContent) {
        if (message == null || message.isBlank())
            return;
        try {
            String json = null;
            if (suggestedProducts != null && !suggestedProducts.isEmpty()) {
                json = objectMapper.writeValueAsString(suggestedProducts);
            }
            ChatMessage chatMessage = ChatMessage.builder()
                    .user(user)
                    .guestToken(user == null ? guestToken : null)
                    .sender(sender)
                    .message(message)
                    .suggestedProductsJson(json)
                    .isRead(false)
                    .isViolation(isViolation)
                    .violationReason(violationReason)
                    .maskedContent(maskedContent)
                    .build();
            chatMessageRepository.save(chatMessage);
        } catch (Exception e) {
            log.warn("Không thể lưu tin nhắn chat vào CSDL: {}", e.getMessage());
        }
    }

    private List<AiSportsAdvisorResponse.SuggestedProduct> extractSuggestedProducts(
            List<Product> relevantProducts,
            List<Product> allInStockProducts,
            String reply,
            String question) {

        NumberFormat currencyFormat = NumberFormat.getCurrencyInstance(VI_LOCALE);
        List<AiSportsAdvisorResponse.SuggestedProduct> list = new ArrayList<>();
        Set<Long> addedIds = new HashSet<>();
        String lowerReply = (reply != null) ? reply.toLowerCase(Locale.ROOT) : "";

        // Ưu tiên 1: Quét toàn bộ sản phẩm đang kinh doanh xem AI có nhắc đích danh
        // hoặc tên rút gọn không
        if (allInStockProducts != null) {
            for (Product p : allInStockProducts) {
                if (isProductMentionedInReply(p, lowerReply)) {
                    if (addedIds.add(p.getId())) {
                        list.add(toSuggestedProduct(p, currencyFormat));
                    }
                }
            }
        }

        // Ưu tiên 2: Nếu AI không nêu đích danh nhưng có relevantProducts (và câu trả lời KHÔNG phải thông báo từ chối/chưa kinh doanh)
        boolean isUnavailableNotice = lowerReply.contains("chưa kinh doanh")
                || lowerReply.contains("chưa có sẵn")
                || lowerReply.contains("không có sẵn")
                || lowerReply.contains("chưa bán")
                || lowerReply.contains("tạm hết")
                || lowerReply.contains("ngoài phạm vi")
                || lowerReply.contains("từ chối phản hồi");

        if (list.isEmpty() && !isUnavailableNotice && relevantProducts != null && !relevantProducts.isEmpty()) {
            for (Product p : relevantProducts) {
                if (addedIds.add(p.getId())) {
                    list.add(toSuggestedProduct(p, currencyFormat));
                }
                if (list.size() >= 3)
                    break;
            }
        }

        return list;
    }

    private boolean isProductMentionedInReply(Product p, String lowerReply) {
        if (lowerReply.isBlank() || p == null)
            return false;

        // 1. Khớp theo slug
        if (p.getSlug() != null && lowerReply.contains(p.getSlug().toLowerCase(Locale.ROOT))) {
            return true;
        }

        String rawName = p.getName() == null ? "" : p.getName();
        String normalizedName = normalizeForSearch(rawName);
        String normalizedReply = normalizeForSearch(lowerReply);

        // 2. Khớp trọn vẹn tên đã chuẩn hóa
        if (!normalizedName.isBlank() && normalizedReply.contains(normalizedName)) {
            return true;
        }

        // 3. Khớp tên cốt lõi (bỏ các chi tiết phụ sau dấu -, –, phẩy, ngoặc)
        // Ví dụ: "adidas boys’ 2-piece full-zip jacket and jogger set – side
        // pockets..."
        // -> core: "adidas boys 2 piece full zip jacket and jogger set"
        String[] parts = rawName.split("[-–,(]");
        if (parts.length > 0) {
            String core = normalizeForSearch(parts[0]);
            if (core.length() >= 8 && normalizedReply.contains(core)) {
                return true;
            }
        }

        return false;
    }

    private String normalizeForSearch(String text) {
        if (text == null)
            return "";
        return Normalizer.normalize(text, Normalizer.Form.NFC)
                .toLowerCase(Locale.ROOT)
                .replace("’", "'")
                .replace("`", "'")
                .replace("“", "\"")
                .replace("”", "\"")
                .replace("real marid", "real madrid")
                .replaceAll("[^a-z0-9\\u00C0-\\u1EF9\\s]", " ")
                .replaceAll("\\s+", " ")
                .trim();
    }

    private AiSportsAdvisorResponse.SuggestedProduct toSuggestedProduct(Product p, NumberFormat currencyFormat) {
        return AiSportsAdvisorResponse.SuggestedProduct.builder()
                .name(p.getName())
                .slug(p.getSlug())
                .price(currencyFormat.format(p.getPrice()))
                .link("/products/" + p.getSlug())
                .build();
    }
}
