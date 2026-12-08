package com.web.ap_sports.catalog;

import com.web.ap_sports.entity.Category;
import com.web.ap_sports.entity.Product;
import com.web.ap_sports.repository.CategoryRepository;
import com.web.ap_sports.repository.ProductRepository;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.data.domain.PageRequest;
import org.springframework.test.context.TestPropertySource;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

/**
 * Kiểm thử truy vấn xếp hạng sản phẩm trong ProductRepository với H2 (PostgreSQL compatibility mode).
 */
@DataJpaTest
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:ranking_test;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.H2Dialect"
})
class ProductRankingRepositoryTest {

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private CategoryRepository categoryRepository;

    @Autowired
    private EntityManager entityManager;

    @Test
    @DisplayName("findFeaturedProductIds va findTopRatedProductIds gioi han dung limit va sap xep on dinh theo id DESC khi trung created_at")
    void shouldApplyLimitAndDeterministicIdTieBreakerWhenCreatedAtMatches() {
        Category category = categoryRepository.save(Category.builder()
                .name("Bong da")
                .slug("bong-da")
                .build());

        Product p1 = productRepository.save(Product.builder()
                .name("Giay A")
                .slug("giay-a")
                .category(category)
                .price(BigDecimal.valueOf(500000))
                .stock(10)
                .status("in_stock")
                .build());
        Product p2 = productRepository.save(Product.builder()
                .name("Giay B")
                .slug("giay-b")
                .category(category)
                .price(BigDecimal.valueOf(600000))
                .stock(10)
                .status("in_stock")
                .build());
        Product p3 = productRepository.save(Product.builder()
                .name("Giay C")
                .slug("giay-c")
                .category(category)
                .price(BigDecimal.valueOf(700000))
                .stock(10)
                .status("in_stock")
                .build());
        Product outOfStock = productRepository.save(Product.builder()
                .name("Giay Het Hang")
                .slug("giay-het-hang")
                .category(category)
                .price(BigDecimal.valueOf(800000))
                .stock(0)
                .status("out_of_stock")
                .build());

        entityManager.flush();

        // Ép tất cả có cùng created_at để kiểm chứng tie-breaker p.id DESC
        LocalDateTime sameTime = LocalDateTime.of(2026, 12, 1, 10, 0, 0);
        entityManager.createNativeQuery("UPDATE products SET created_at = :ts")
                .setParameter("ts", sameTime)
                .executeUpdate();
        entityManager.clear();

        List<Long> featuredTop2 = productRepository.findFeaturedProductIds(2);
        assertEquals(List.of(p3.getId(), p2.getId()), featuredTop2);

        List<Long> featuredAll = productRepository.findFeaturedProductIds(10);
        assertEquals(List.of(p3.getId(), p2.getId(), p1.getId()), featuredAll);

        List<Long> topRatedTop2 = productRepository.findTopRatedProductIds(PageRequest.of(0, 2));
        assertEquals(List.of(p3.getId(), p2.getId()), topRatedTop2);

        // Xác nhận sản phẩm hết hàng không lọt vào danh sách
        assertEquals(false, featuredAll.contains(outOfStock.getId()));
    }
}
