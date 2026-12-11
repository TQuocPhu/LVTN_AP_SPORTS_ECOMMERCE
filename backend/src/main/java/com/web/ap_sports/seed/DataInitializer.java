package com.web.ap_sports.seed;

import com.web.ap_sports.entity.Permission;
import com.web.ap_sports.entity.Role;
import com.web.ap_sports.entity.RolePermission;
import com.web.ap_sports.entity.RolePermissionId;
import com.web.ap_sports.enums.UserRole;
import com.web.ap_sports.entity.User;
import com.web.ap_sports.enums.UserStatus;
import com.web.ap_sports.repository.PermissionRepository;
import com.web.ap_sports.repository.RolePermissionRepository;
import com.web.ap_sports.repository.RoleRepository;
import com.web.ap_sports.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Component khởi tạo dữ liệu mẫu (Data Seeder).
 * Tự động nạp dữ liệu ban đầu cho các bảng `roles`, `permissions`, `role_permissions` và `users` mẫu nếu chưa có dữ liệu.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class DataInitializer implements CommandLineRunner {

    private final RoleRepository roleRepository;
    private final PermissionRepository permissionRepository;
    private final RolePermissionRepository rolePermissionRepository;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JdbcTemplate jdbcTemplate;

    @Override
    @Transactional
    public void run(String... args) {
        fixDatabaseSchema();
        seedRolesAndPermissions();
        seedDefaultUsers();
    }

    private void fixDatabaseSchema() {
        try {
            jdbcTemplate.execute("ALTER TABLE product_images ALTER COLUMN image_path TYPE TEXT;");
            log.info("Đã cập nhật cột image_path bảng product_images sang TEXT thành công.");
        } catch (Exception e) {
            log.debug("Bỏ qua alter column image_path (có thể cột đã là TEXT hoặc DB khác): {}", e.getMessage());
        }

        try {
            jdbcTemplate.execute("ALTER TABLE notifications ALTER COLUMN message DROP NOT NULL;");
            jdbcTemplate.execute("ALTER TABLE notifications ADD COLUMN IF NOT EXISTS title VARCHAR(255);");
            log.info("Đã cập nhật schema bảng notifications (bỏ NOT NULL message và thêm title) thành công.");
        } catch (Exception e) {
            log.debug("Bỏ qua alter notifications schema: {}", e.getMessage());
        }

        try {
            jdbcTemplate.execute("ALTER TABLE orders ADD COLUMN IF NOT EXISTS assigned_shipper_id BIGINT;");
            log.info("Đã kiểm tra/thêm cột assigned_shipper_id vào bảng orders thành công.");
        } catch (Exception e) {
            log.debug("Bỏ qua alter orders schema: {}", e.getMessage());
        }
    }

    private void seedRolesAndPermissions() {
        // 1. Khởi tạo danh sách Vai Trò (Roles)
        Role adminRole = getOrCreateRole(UserRole.ADMIN.name());
        Role staffRole = getOrCreateRole(UserRole.STAFF.name());
        Role warehouseRole = getOrCreateRole(UserRole.WAREHOUSE_MANAGER.name());
        Role customerRole = getOrCreateRole(UserRole.CUSTOMER.name());
        Role ghnStationRole = getOrCreateRole(UserRole.GHN_STATION.name());
        Role ghnShipperRole = getOrCreateRole(UserRole.GHN_SHIPPER.name());

        // 2. Khởi tạo danh sách Quyền Hạn (Permissions) theo từng cụm chức năng
        Permission pUserMgmt = getOrCreatePermission("MANAGE_USERS");
        Permission pProductMgmt = getOrCreatePermission("MANAGE_PRODUCTS");
        Permission pCategoryMgmt = getOrCreatePermission("MANAGE_CATEGORIES");
        Permission pVoucherMgmt = getOrCreatePermission("MANAGE_VOUCHERS");
        Permission pReviewMgmt = getOrCreatePermission("MANAGE_REVIEWS");
        Permission pContactMgmt = getOrCreatePermission("MANAGE_CONTACTS");
        Permission pOrderMgmt = getOrCreatePermission("MANAGE_ORDERS");
        Permission pInventoryMgmt = getOrCreatePermission("MANAGE_INVENTORY");
        Permission pReportMgmt = getOrCreatePermission("VIEW_REPORTS");
        Permission pCustomerStorefront = getOrCreatePermission("CUSTOMER_STOREFRONT");
        Permission pSupportLiveChat = getOrCreatePermission("SUPPORT_LIVE_CHAT");

        // 3. Phân quyền cho Vai Trò ADMIN (Toàn quyền quản trị)
        assignPermissionToRole(adminRole, pUserMgmt);
        assignPermissionToRole(adminRole, pProductMgmt);
        assignPermissionToRole(adminRole, pCategoryMgmt);
        assignPermissionToRole(adminRole, pVoucherMgmt);
        assignPermissionToRole(adminRole, pReviewMgmt);
        assignPermissionToRole(adminRole, pContactMgmt);
        assignPermissionToRole(adminRole, pOrderMgmt);
        assignPermissionToRole(adminRole, pInventoryMgmt);
        assignPermissionToRole(adminRole, pReportMgmt);
        assignPermissionToRole(adminRole, pCustomerStorefront);
        assignPermissionToRole(adminRole, pSupportLiveChat);

        // 4. Phân quyền cho Vai Trò STAFF (Quản lý đơn hàng, sản phẩm, đánh giá, liên hệ, báo cáo cá nhân, live chat)
        assignPermissionToRole(staffRole, pOrderMgmt);
        assignPermissionToRole(staffRole, pProductMgmt);
        assignPermissionToRole(staffRole, pReviewMgmt);
        assignPermissionToRole(staffRole, pContactMgmt);
        assignPermissionToRole(staffRole, pReportMgmt);
        assignPermissionToRole(staffRole, pSupportLiveChat);

        // 5. Phân quyền cho Vai Trò WAREHOUSE_MANAGER (Chỉ quản lý kho hàng, nhập xuất, tồn kho; thu hồi quyền thêm/sửa/xóa sản phẩm)
        assignPermissionToRole(warehouseRole, pInventoryMgmt);
        revokePermissionFromRole(warehouseRole, pProductMgmt);

        // 6. Phân quyền cho Vai Trò CUSTOMER (Quyền mua hàng Storefront)
        assignPermissionToRole(customerRole, pCustomerStorefront);

        // 7. Phân quyền cho Vai Trò GHN_STATION (Quyền quản lý vận chuyển logistics)
        Permission pLogisticsStation = getOrCreatePermission("LOGISTICS_STATION_ACCESS");
        assignPermissionToRole(ghnStationRole, pLogisticsStation);

        // 8. Phân quyền cho Vai Trò GHN_SHIPPER (Quyền giao hàng Shipper)
        Permission pLogisticsShipper = getOrCreatePermission("LOGISTICS_SHIPPER_ACCESS");
        assignPermissionToRole(ghnShipperRole, pLogisticsShipper);

        log.info("Khởi tạo thành công dữ liệu mẫu cho bảng roles, permissions và role_permissions.");
    }

    private void seedDefaultUsers() {
        Role adminRole = roleRepository.findByName(UserRole.ADMIN.name()).orElseThrow();
        Role staffRole = roleRepository.findByName(UserRole.STAFF.name()).orElseThrow();
        Role warehouseRole = roleRepository.findByName(UserRole.WAREHOUSE_MANAGER.name()).orElseThrow();
        Role customerRole = roleRepository.findByName(UserRole.CUSTOMER.name()).orElseThrow();
        Role ghnStationRole = roleRepository.findByName(UserRole.GHN_STATION.name()).orElseThrow();
        Role ghnShipperRole = roleRepository.findByName(UserRole.GHN_SHIPPER.name()).orElseThrow();

        getOrCreateUser("admin@example.com", "Admin@123", "Quản Trị Viên", adminRole);
        getOrCreateUser("staff@example.com", "Staff@123", "Nhân Viên", staffRole);
        getOrCreateUser("warehouse@example.com", "Warehouse@123", "Quản Lý Kho", warehouseRole);
        getOrCreateUser("customer@example.com", "Customer@123", "Khách Hàng Mẫu", customerRole);
        getOrCreateUser("station1@ghn.vn", "Station@123", "Quản lý Bưu Cục Port 1 (GHN)", ghnStationRole);
        getOrCreateUser("station2@ghn.vn", "Station@123", "Quản lý Bưu Cục Port 2 (GHN)", ghnStationRole);
        getOrCreateUser("shipper@ghn.vn", "Shipper@123", "Tài xế/Giao hàng (GHN Shipper)", ghnShipperRole);

        log.info("Khởi tạo thành công dữ liệu người dùng mẫu mặc định.");
    }

    private User getOrCreateUser(String email, String rawPassword, String name, Role role) {
        return userRepository.findByEmail(email).orElseGet(() -> {
            User user = User.builder()
                    .email(email)
                    .password(passwordEncoder.encode(rawPassword))
                    .name(name)
                    .role(role)
                    .status(UserStatus.active)
                    .emailVerifiedAt(LocalDateTime.now())
                    .build();
            log.info("Seed tài khoản người dùng mẫu mới: {} với vai trò: {}", email, role.getName());
            return userRepository.save(user);
        });
    }

    private Role getOrCreateRole(String roleName) {
        return roleRepository.findByName(roleName)
                .orElseGet(() -> {
                    Role role = Role.builder().name(roleName).build();
                    log.info("Tạo vai trò mới: {}", roleName);
                    return roleRepository.save(role);
                });
    }

    private Permission getOrCreatePermission(String permissionName) {
        return permissionRepository.findByName(permissionName)
                .orElseGet(() -> {
                    Permission permission = Permission.builder().name(permissionName).build();
                    log.info("Tạo quyền hạn mới: {}", permissionName);
                    return permissionRepository.save(permission);
                });
    }

    private void assignPermissionToRole(Role role, Permission permission) {
        RolePermissionId id = new RolePermissionId(role.getId(), permission.getId());
        if (!rolePermissionRepository.existsById(id)) {
            RolePermission rolePermission = RolePermission.builder()
                    .id(id)
                    .role(role)
                    .permission(permission)
                    .build();
            rolePermissionRepository.save(rolePermission);
        }
    }

    private void revokePermissionFromRole(Role role, Permission permission) {
        RolePermissionId id = new RolePermissionId(role.getId(), permission.getId());
        if (rolePermissionRepository.existsById(id)) {
            rolePermissionRepository.deleteById(id);
            log.info("Đã thu hồi quyền [{}] khỏi vai trò [{}].", permission.getName(), role.getName());
        }
    }
}
