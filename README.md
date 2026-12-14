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
└── infra/                    # Shared infrastructure tools
    └── pgadmin/
        ├── compose.yml
        ├── .env.example
        └── servers.json      #   databases listed in pgAdmin
```

## Conventions

| Item | Convention | Example |
|---|---|---|
| Language | **English only** for everything in the repo: code, comments, docs, commit messages, PRs, config, error messages | |
| Module folder | `<module>/`, `infra/<tool>/` | `auth/`, `infra/pgadmin/` |
| Service name | `<module>-<component>` | `auth-keycloak`, `auth-postgres` |
| Container name | `fire-<service>` | `fire-auth-keycloak` |
| Database | One dedicated Postgres per module | `auth-postgres` |
| Configuration | `.env` inside the module folder, with a committed `.env.example` | `auth/.env` |
| Network | All modules share the `fire-net` network and reach each other by service name | `http://auth-keycloak:8080` |

### Host ports

| Service | Port |
|---|---|
| auth-postgres (localhost only) | 41410 |
| pgadmin | 41411 |
| auth-keycloak | 41412 |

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
