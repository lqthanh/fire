# Firewall Manager (chưa triển khai)

Ứng dụng quản lý Windows Firewall. Stack dự kiến: **Node.js + Postgres riêng**,
đăng nhập qua SSO của module `auth` (Keycloak, realm `fire`).

## Cấu trúc dự kiến

```
apps/firewall-manager/
├── compose.yml        # services: firewall-api, firewall-postgres
├── .env.example       # FIREWALL_DB_PASSWORD, FIREWALL_API_PORT, OIDC_*
├── Dockerfile
├── package.json
├── src/
└── db/
    └── migrations/
```

## Khi bắt đầu làm

1. Tạo các file trên. Đặt tên service có tiền tố `firewall-` và container có tiền tố `fire-firewall-`.
2. Dùng cổng trong dải `4142x` (xem bảng cổng trong README ở gốc repo).
3. Bỏ comment dòng `include` của module này trong `docker-compose.yml` ở gốc.
4. Thêm server `firewall-postgres` vào `infra/pgadmin/servers.json`.
5. Tạo client `firewall-manager` trong realm `fire` của Keycloak.
