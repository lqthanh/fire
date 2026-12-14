# Realm import

Put realm export files (`*.json`) in this folder. On startup Keycloak
(`--import-realm`) creates each realm that **does not exist yet**.

Export a running realm to a file:

```bash
docker exec fire-auth-keycloak /opt/keycloak/bin/kc.sh export \
  --dir /tmp/export --realm fire --users realm_file
docker cp fire-auth-keycloak:/tmp/export/fire-realm.json auth/keycloak/import/
```

> Do not commit files containing real user passwords or client secrets.
