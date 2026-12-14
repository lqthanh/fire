# FIRE

Hệ thống gồm nhiều module, đăng nhập tập trung (SSO) qua **Keycloak**.
Mỗi module tự quản lý service, cấu hình (`.env`) và database của mình.

## Cấu trúc thư mục

```
fire/
├── docker-compose.yml        # Compose gốc: include các module bên dưới
├── auth/                     # Module xác thực (SSO)
│   ├── compose.yml           #   auth-keycloak + auth-postgres
│   ├── .env.example
│   └── keycloak/
│       └── import/           #   realm *.json, tự import khi khởi động
├── infra/                    # Công cụ hạ tầng dùng chung
│   └── pgadmin/
│       ├── compose.yml
│       ├── .env.example
│       └── servers.json      #   danh sách DB hiện trong pgAdmin
└── apps/                     # Các ứng dụng nghiệp vụ
    └── firewall-manager/     #   Node.js + Postgres (chưa triển khai)
```

## Quy ước

| Hạng mục | Quy ước | Ví dụ |
|---|---|---|
| Thư mục module | `auth/`, `infra/<tool>/`, `apps/<tên-app>/` | `apps/firewall-manager/` |
| Tên service | `<module>-<thành phần>` | `auth-keycloak`, `firewall-postgres` |
| Tên container | `fire-<service>` | `fire-auth-keycloak` |
| Database | Mỗi module một Postgres riêng | `auth-postgres`, `firewall-postgres` |
| Cấu hình | `.env` nằm trong thư mục module, commit kèm `.env.example` | `auth/.env` |
| Mạng | Mọi module dùng chung mạng `fire-net`, gọi nhau bằng tên service | `http://auth-keycloak:8080` |

### Cổng (host)

| Dải | Module | Service | Cổng |
|---|---|---|---|
| 4141x | auth + infra | auth-postgres (chỉ localhost) | 41410 |
| | | pgadmin | 41411 |
| | | auth-keycloak | 41412 |
| 4142x | firewall-manager | (dự kiến) | 41420+ |
| 4143x… | app tiếp theo | | |

## Chạy

```bash
cp auth/.env.example auth/.env
```

```bash
cp infra/pgadmin/.env.example infra/pgadmin/.env
```

Sửa mật khẩu trong các file `.env` vừa tạo, rồi chạy:

```bash
docker compose up -d
```

| Dịch vụ | URL |
|---|---|
| Keycloak admin | http://localhost:41412/admin |
| pgAdmin | http://localhost:41411 |
| Postgres (auth) | `localhost:41410`, db/user `keycloak` |

Chạy riêng một module: `docker compose -f auth/compose.yml up -d`.

## Thêm một app mới

1. Tạo `apps/<tên-app>/` gồm `compose.yml`, `.env.example` và mã nguồn (xem `apps/firewall-manager/README.md`).
2. Thêm vào `docker-compose.yml` ở gốc:
   ```yaml
   - path: apps/<tên-app>/compose.yml
     env_file: apps/<tên-app>/.env
   ```
3. Thêm DB của app vào `infra/pgadmin/servers.json`.
4. Tạo client cho app trong realm Keycloak. Lưu user bên app theo `sub` của token, không dùng email.
