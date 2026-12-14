# FIRE

A multi-module system with centralized sign-in (SSO) through **Keycloak**.
Each module owns its services, configuration (`.env`) and database.

## Folder structure

```
fire/
├── docker-compose.yml        # Root compose: includes the modules below
├── auth/                     # Authentication module (SSO)
│   ├── compose.yml           #   auth (Keycloak) + auth-db (Postgres)
│   └── .env.example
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
| Service name | Main service: `<module>`; database: `<module>-db` | `auth`, `auth-db` |
| Container name | Same as the service name | `auth`, `auth-db` |
| Database name / user | Same as the module name | `auth` |
| Volume name | `<service>-data` | `auth-db-data` |
| Env variables | Prefixed with the module name in upper case | `AUTH_PORT`, `AUTH_DB_PASSWORD` |
| Database | One dedicated Postgres per module | `auth-db` |
| Configuration | `.env` inside the module folder, with a committed `.env.example` | `auth/.env` |
| Network | All modules share the `fire` network and reach each other by service name | `http://auth:8080` |

### Host ports

| Service | Port |
|---|---|
| auth-db (localhost only) | 41410 |
| pgadmin | 41411 |
| auth | 41412 |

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
| auth (Keycloak admin) | http://localhost:41412/admin |
| pgAdmin | http://localhost:41411 |
| auth-db (Postgres) | `localhost:41410`, db/user `auth` |

Run a single module: `docker compose -f auth/compose.yml up -d`.
