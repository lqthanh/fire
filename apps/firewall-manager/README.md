# Firewall Manager (not implemented yet)

Windows Firewall management application. Planned stack: **Node.js + a dedicated Postgres**,
with sign-in through the `auth` module's SSO (Keycloak, realm `fire`).

## Planned layout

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

## Getting started

1. Create the files above. Prefix service names with `firewall-` and container names with `fire-firewall-`.
2. Use ports in the `4142x` range (see the port table in the root README).
3. Uncomment this module's `include` entry in the root `docker-compose.yml`.
4. Add the `firewall-postgres` server to `infra/pgadmin/servers.json`.
5. Create a `firewall-manager` client in Keycloak's `fire` realm.
