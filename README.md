# FIRE

A multi-module system with centralized sign-in (SSO) through **Keycloak**.
Each module owns its services, configuration (`.env`) and database.

## Folder structure

```
fire/
├── docker-compose.yml        # Root compose: includes the modules below
├── auth/                     # Authentication module (SSO)
│   ├── compose.yml           #   auth-keycloak + auth-postgres
│   ├── .env.example
│   └── keycloak/
│       └── import/           #   realm *.json, imported on startup
├── infra/                    # Shared infrastructure tools
│   └── pgadmin/
│       ├── compose.yml
│       ├── .env.example
│       └── servers.json      #   databases listed in pgAdmin
└── apps/                     # Business applications
    └── firewall-manager/     #   Node.js + Postgres (not implemented yet)
```

## Conventions

| Item | Convention | Example |
|---|---|---|
| Language | **English only** for everything in the repo: code, comments, docs, commit messages, PRs, config, error messages | |
| Module folder | `auth/`, `infra/<tool>/`, `apps/<app-name>/` | `apps/firewall-manager/` |
| Service name | `<module>-<component>` | `auth-keycloak`, `firewall-postgres` |
| Container name | `fire-<service>` | `fire-auth-keycloak` |
| Database | One dedicated Postgres per module | `auth-postgres`, `firewall-postgres` |
| Configuration | `.env` inside the module folder, with a committed `.env.example` | `auth/.env` |
| Network | All modules share the `fire-net` network and reach each other by service name | `http://auth-keycloak:8080` |

### Host ports

| Range | Module | Service | Port |
|---|---|---|---|
| 4141x | auth + infra | auth-postgres (localhost only) | 41410 |
| | | pgadmin | 41411 |
| | | auth-keycloak | 41412 |
| 4142x | firewall-manager | (planned) | 41420+ |
| 4143x… | next app | | |

## Running

```bash
cp auth/.env.example auth/.env
```

```bash
cp infra/pgadmin/.env.example infra/pgadmin/.env
```

Change the passwords in the new `.env` files, then run:

```bash
docker compose up -d
```

| Service | URL |
|---|---|
| Keycloak admin | http://localhost:41412/admin |
| pgAdmin | http://localhost:41411 |
| Postgres (auth) | `localhost:41410`, db/user `keycloak` |

Run a single module: `docker compose -f auth/compose.yml up -d`.

## Adding a new app

1. Create `apps/<app-name>/` with `compose.yml`, `.env.example` and the source code (see `apps/firewall-manager/README.md`).
2. Add it to the root `docker-compose.yml`:
   ```yaml
   - path: apps/<app-name>/compose.yml
     env_file: apps/<app-name>/.env
   ```
3. Add the app's database to `infra/pgadmin/servers.json`.
4. Create a client for the app in the Keycloak realm. Key the app's users by the token's `sub`, not by email.
