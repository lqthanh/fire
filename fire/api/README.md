# fire-api

Backend of the FIRE module: a NestJS API over `fire-db` (PostgreSQL).

| Concern | Choice |
|---|---|
| Framework | NestJS 12 (ESM), Express adapter |
| ORM and migrations | TypeORM (`@nestjs/typeorm`): entity classes, migrations generated from entity changes |
| Authentication | Keycloak access tokens (realm `fire`), verified against the realm's JWKS |
| Authorization | `@nestjs/authorization`: every route is denied unless it declares a check |
| API docs | Swagger UI at `/docs`, OpenAPI JSON at `/docs-json` |
| Configuration | `@nestjs/config`, validated with Zod (`src/config/env.schema.ts`) |
| Health | `/health` (liveness), `/ready` (database reachable) |
| Tests and lint | Vitest, oxlint, Prettier |

## Layout

```
src/
├── main.ts                  # bootstrap: prefix /api, CORS, Swagger, shutdown hooks
├── app.module.ts            # root module
├── swagger.ts
├── config/env.schema.ts     # every environment variable, validated at startup
├── database/
│   ├── database.module.ts   # TypeOrmModule for the app
│   ├── database.options.ts  # options shared by the app and the CLI
│   ├── data-source.ts       # TypeORM CLI entry point
│   └── migrations/          # generated migrations, committed
├── auth/                    # Keycloak token verification, GET /api/auth/me
└── health/                  # /health and /ready
```

## Local development

Requires Node.js 22.12+ and npm 11 (npm 10 fails to install this dependency tree).
Start `fire-db` (and `auth`) with Docker, then:

```bash
cp .env.example .env
```

```bash
npm install
```

```bash
npm run start:dev
```

Swagger UI: http://localhost:41421/docs

## Database migrations

The schema is never synchronized automatically. After changing an entity:

```bash
npm run migration:generate -- src/database/migrations/<Name>
```

Review the generated SQL, commit it, then apply it:

```bash
npm run migration:run
```

Other commands: `npm run migration:show`, `npm run migration:revert`,
`npm run migration:create -- src/database/migrations/<Name>` (empty migration).
In Docker, `fire-api` applies pending migrations at startup (`FIRE_DB_MIGRATIONS_RUN=true`).

## Keycloak setup expected by the API

In realm `fire`:

- Client `fire-api`: represents this API. Its client roles are read as the caller's roles,
  together with the realm roles.
- Frontend clients (and `fire-swagger` for Swagger UI): public clients with
  authorization code + PKCE, plus an **audience mapper** that adds `fire-api` to the
  access token's `aud`. Without it the API answers 401.
- `FIRE_AUTH_ISSUER` must equal the `iss` claim, i.e. the realm URL as browsers see it
  (`AUTH_HOSTNAME` + `/realms/fire`). `FIRE_AUTH_JWKS_URL` may use an internal URL.
