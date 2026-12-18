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
├── fire/                     # Firewall rule management module
│   ├── compose.yml           #   fire-web (React) + fire-api (NestJS) + fire-db (Postgres)
│   ├── .env.example
│   ├── api/                  #   fire-api source code (see fire/api/README.md)
│   └── web/                  #   fire-web source code (see fire/web/README.md)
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
| Module folder | `<module>/`, `infra/<tool>/`; source code of a service in `<module>/<part>/` | `auth/`, `fire/api/`, `infra/pgadmin/` |
| Service name | Main service: `<module>`, or `<module>-<part>` when the module has several; database: `<module>-db` | `auth`, `fire-api`, `auth-db` |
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
| fire-db (localhost only) | 41420 |
| fire-api | 41421 |
| fire-web | 41422 |

Each module gets its own block of ten ports: `auth` 4141x, `fire` 4142x.
The `fire-web` end-to-end tests run their own stack on 41425 (web), 41426 (api) and 41427
(fake Keycloak).

## Running

```bash
cp auth/.env.example auth/.env
```

```bash
cp fire/.env.example fire/.env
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
| fire-web | http://localhost:41422 |
| fire-api (Swagger UI) | http://localhost:41421/docs |
| fire-db (Postgres) | `localhost:41420`, db/user `fire` |

Run a single module: `docker compose -f auth/compose.yml up -d`.
