# Realm import

Đặt file realm export (`*.json`) vào thư mục này. Khi khởi động, Keycloak
(`--import-realm`) sẽ tự tạo realm nếu realm đó **chưa tồn tại**.

Export realm đang chạy ra file:

```bash
docker exec fire-auth-keycloak /opt/keycloak/bin/kc.sh export \
  --dir /tmp/export --realm fire --users realm_file
docker cp fire-auth-keycloak:/tmp/export/fire-realm.json auth/keycloak/import/
```

> Không commit file có chứa mật khẩu user hay client secret thật.
