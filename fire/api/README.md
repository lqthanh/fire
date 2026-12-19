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
├── main.ts                  # bootstrap: CORS, Swagger, listen
├── app.setup.ts             # request id, security headers, body limit, prefix /api, pipe, filter
├── app.module.ts            # root module
├── swagger.ts               # OpenAPI document and Swagger UI
├── openapi.ts               # writes openapi.json without a database (`npm run openapi`)
├── config/env.schema.ts     # every environment variable, validated at startup
├── common/
│   ├── database/            # BaseEntity, BaseRepository, snake_case naming, Postgres errors
│   ├── http/                # Problem Details filter, validation pipe, request id
│   └── crud/                # BaseCrudService, CrudController(), query/response schemas, ETags
├── database/
│   ├── database.module.ts   # TypeOrmModule for the app
│   ├── database.options.ts  # options shared by the app and the CLI
│   ├── data-source.ts       # TypeORM CLI entry point
│   └── migrations/          # generated migrations, committed
├── auth/                    # Keycloak token verification, RolePolicy, GET /api/auth/me
├── users/                   # user_profile: names of the users in audit fields
├── rules/                   # firewall rules and their addresses
└── health/                  # /health and /ready
test/                        # e2e tests (real app, PostgreSQL, fake Keycloak)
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

## Resources

| Resource | Table | Read | Write |
|---|---|---|---|
| `/api/rules` | `rule` | any signed-in user | `rule-admin` |
| `/api/rule-addresses` | `rule_address` | any signed-in user | `rule-admin`, or `ip-register` for the addresses they registered |

### `rule`: one Windows Firewall rule

Columns follow the tabs of the rule's Properties dialog. Empty lists mean "any".

| Tab | Columns | PowerShell |
|---|---|---|
| (identity) | `id` | `-Name FIRE-<id>` |
| General | `display_name` (unique), `description`, `enabled`, `action` (`allow` / `block`) | `-DisplayName`, `-Description`, `-Enabled`, `-Action` |
| (new) | `direction` (`inbound` / `outbound`) | `-Direction` |
| Programs and Services | none: every rule applies to all programs and services | no `-Program`, no `-Service` |
| Protocols and Ports | `protocol` (`tcp` / `udp`), `local_ports`, `remote_ports` | `-Protocol`, `-LocalPort`, `-RemotePort` |
| Scope | `local_address_mode`, `remote_address_mode` (`any` / `specific`) + `rule_address` rows | `-LocalAddress`, `-RemoteAddress` |
| Advanced | `profiles`, `interface_types`, `edge_traversal` | `-Profile`, `-InterfaceType`, `-EdgeTraversalPolicy` |

The Programs and Services tab is left out on purpose: a program path typed on the web cannot be
checked against the target machine, and free text passed to the command is an injection risk.
The API rejects `program` and `service` in a body (400, unknown field).

Rules are TCP or UDP only (required, no default): FIRE opens ports for web apps and game
servers, and those are the only protocols with ports. Any, ICMP and protocol numbers are left
out; the ICMP that networking needs (ping, path MTU discovery, IPv6 neighbor discovery) is
already allowed by Windows' built-in Core Networking rules. A CHECK constraint keeps other
values out of the table.

Ports are numbers (`443`) or ranges (`27015-27030`) only. Windows port keywords (`RPC`,
`RPCEPMap`, `IPHTTPSIn`, `IPHTTPSOut`, `Teredo`, `PlayToDiscovery`) are left out: they stand for
ports Windows picks at run time for its own services, which FIRE does not manage. CHECK
constraints keep anything but digits, `-` and `,` out of the port columns.

Checked as Windows does: edge traversal other than `block` needs `inbound`. Ports are
normalized (`0053` -> `53`, duplicates removed).

### `rule_address`: one address of a rule's Scope tab

A rule address has three fields: `ruleId`, `side` and `address`. `side` is `remote` (default)
or `local`; `address` is an IP, a subnet (CIDR or mask) or a range `a-b`, as in Windows' "IP
Address" dialog. Windows keywords (`LocalSubnet`, `DNS`, `DefaultGateway`, ...) are left out on
both sides: FIRE scopes rules to known addresses. Addresses are stored in canonical form
(`10.0.0.1/32` -> `10.0.0.1`), so `UNIQUE (rule_id, side, address)` also catches the same
address written differently. An address can only be added on a side whose mode is `specific`
(422 otherwise), and is deleted with its rule.

### `user_profile`

A copy of each Keycloak user (id = `sub`, username, display name, email), refreshed from the
token when the user calls the API. Audit fields in responses use it:
`"createdBy": { "id": "...", "username": "ada", "displayName": "Ada Admin" }`.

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

## REST conventions

Every resource built on `CrudController()` exposes the same routes under `/api/<resources>`:

| Route | Success | Errors |
|---|---|---|
| `GET /` `?page=1&limit=20&sort=name,-createdOn` + filters | 200 `{ items, page, limit, total }` | 400 |
| `GET /:id` | 200 + `ETag` | 400, 404 |
| `POST /` | 201 + `Location` + `ETag` | 400, 409 |
| `PATCH /:id` (partial update, optional `If-Match`) | 200 + `ETag` | 400, 404, 409, 412 |
| `DELETE /:id` (optional `If-Match`) | 204 | 404, 409, 412 |

Every route answers 401 without a valid token and 403 without a required role.

- Names: plural nouns in the path (`/api/rules`), camelCase JSON fields. Actions that are
  not CRUD are sub-resources: `POST /api/rules/:id/apply`.
- Bodies are validated with Zod; unknown fields are rejected (400). A unique or foreign-key
  violation is a 409.
- Optimistic concurrency: the `ETag` is the row `version`. Send it back in `If-Match`;
  if someone changed the row in between, the write answers 412.
- Errors are Problem Details (see below).

## Errors

Every error answers `application/problem+json` ([RFC 9457](https://www.rfc-editor.org/rfc/rfc9457)),
documented in OpenAPI as the `Problem` schema:

```json
{
  "type": "about:blank",
  "title": "Bad Request",
  "status": 400,
  "detail": "The request is not valid",
  "instance": "/api/rules",
  "code": "validation_failed",
  "requestId": "6f0c…",
  "errors": [{ "location": "body", "field": "localPorts", "message": "…" }]
}
```

- `code` is stable and meant for clients; `detail` is for people. Default codes follow the
  status (`bad_request`, `unauthorized`, `forbidden`, `not_found`, `conflict`,
  `precondition_failed`, `payload_too_large`, `internal_error`, …). Domain codes:
  `validation_failed` (400, with `errors`), `version_mismatch` (412), `duplicate` and
  `in_use` (409), `not_owner` (403), `rule_not_found` and `address_scope_any` (422).
- `errors` lists field problems with their `location` (`body`, `query`, `path`, `header`).
- `requestId` echoes the `X-Request-Id` header, which every response carries. A client
  may send its own (`[\w.-]{1,128}`); otherwise the API makes one. Server logs carry it.
- 5xx answers never expose internals: the detail is generic and the error is logged.
- Throwing: use Nest's `HttpException` subclasses. Give a domain code with
  `problemBody(code, detail)` (`src/common/http/problem.ts`); throw
  `RequestValidationException` for field problems found after the schema check.
  Document error statuses on a route with `@ApiProblemResponses(...)`.

## Security

- Security headers through helmet (CSP, `X-Content-Type-Options`, `X-Frame-Options`, …);
  no `X-Powered-By`. Express's automatic ETag is off; only single resources carry
  their version as `ETag`.
- JSON bodies are limited to 100 kB (413 beyond).
- CORS is off unless `FIRE_API_CORS_ORIGINS` lists origins.
- Unknown body fields are rejected (no mass assignment); sort fields are whitelisted;
  searches use bound parameters with escaped `LIKE` wildcards.
- Every input is checked against an allow-list before it reaches the database or a firewall
  command (patterns in `src/common/validation/text.ts` and the rule schemas):

  | Input | Allowed |
  |---|---|
  | Rule name, `?search=` on rules | letters (any script), digits, spaces and `- _ . , : ( ) [ ] / + # @`; stored in NFC |
  | Description | visible characters, spaces, line breaks and tabs; CRLF stored as LF |
  | Ports | numbers and ranges (`443`, `27015-27030`) |
  | Address, `?search=` on addresses | digits, `a-f` (IPv6), `. : / -` (then parsed strictly) |
  | Enums, ids, paging, sort, booleans | their exact values |
  | `If-Match` | one ETag of at most 10 digits, within the int range |
  | `X-Request-Id` | `[\w.-]{1,128}`, else replaced |
  | Keycloak claims | strings that fit their columns, without control characters |

  Quotes, backticks, `$ ; | & < > { } \ % ! * = ~ ^ ?`, control characters (line breaks, NUL,
  escape) and invisible format characters (zero-width spaces, right-to-left overrides) cannot
  reach a rule name. The future command runner must still pass values as data (parameters,
  never a command string built by concatenation): the allow-list is a second line of defense.
- CHECK constraints keep the same rules in the database: no control characters in names and
  descriptions, digits only in ports, canonical address characters only (no keywords).

## OpenAPI document and web client

```bash
npm run openapi
```

Builds the app and writes `openapi.json` without a database. `fire-web` generates its API
client from it (`npm run api:generate` in `../web`). Commit both after any change to routes
or schemas. Every operation has an `operationId` and every schema a component name
(`.meta({ id })`), so the generated names stay stable.

## Entities

Every entity extends `UuidEntity` (UUID key) or `IntEntity` (identity key), which both extend
`BaseEntity<TId>` and its audit columns:

| Column | Set by |
|---|---|
| `id` | PostgreSQL (`gen_random_uuid()` or identity) |
| `created_by`, `updated_by` | `BaseRepository`, from the caller's Keycloak `sub` (null for system writes) |
| `created_on`, `updated_on` | TypeORM (`timestamptz`) |
| `version` | TypeORM, incremented on every update |

Tables and columns are snake_case (`SnakeNamingStrategy`); properties stay camelCase.

## Adding a resource

One folder per resource, e.g. `src/rules/`:

```ts
// rule.entity.ts
@Entity()
export class Rule extends UuidEntity {
  @Column({ unique: true }) name: string;
  @Column({ default: true }) enabled: boolean;
}

// rule.schemas.ts
export const createRuleSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  enabled: z.boolean().default(true),
});
export const updateRuleSchema = patchSchema(createRuleSchema); // never .partial(): it re-applies defaults
export const ruleResponseSchema = z
  .object({ id: z.uuid(), name: z.string(), enabled: z.boolean() })
  .extend(auditResponseSchema.shape);
export const ruleListQuerySchema = listQuerySchema(['name', 'createdOn']).extend({
  enabled: z.stringbool().optional(),
});

// rule.repository.ts: the entity's own queries go here
@Injectable()
export class RuleRepository extends BaseRepository<Rule> {
  constructor(@InjectRepository(Rule) repository: Repository<Rule>, auth: AuthenticationContext) {
    super(repository, auth);
  }
}

// rules.service.ts: business rules; override create/update/remove to add more
@Injectable()
export class RulesService extends BaseCrudService<Rule, CreateRule, UpdateRule, RuleResponse, RuleListQuery> {
  protected readonly resourceName = 'Rule';
  constructor(repository: RuleRepository) {
    super(repository);
  }
  protected toResponse(rule: Rule): RuleResponse {
    return { id: rule.id, name: rule.name, enabled: rule.enabled, ...toAuditResponse(rule) };
  }
  protected buildWhere(query: RuleListQuery): FindOptionsWhere<Rule> {
    return query.enabled === undefined ? {} : { enabled: query.enabled };
  }
}

// rules.controller.ts
@ApiTags('rules')
@Controller('rules')
export class RulesController extends CrudController({
  name: 'rule',
  idSchema: uuidIdSchema,
  createSchema: createRuleSchema,
  updateSchema: updateRuleSchema,
  responseSchema: ruleResponseSchema,
  listQuerySchema: ruleListQuerySchema,
  roles: { create: ['rule-admin'], update: ['rule-admin'], delete: ['rule-admin'] },
}) {
  constructor(service: RulesService) {
    super(service);
  }
}

// rules.module.ts, then add RulesModule to AppModule's imports
@Module({
  imports: [TypeOrmModule.forFeature([Rule])],
  controllers: [RulesController],
  providers: [RuleRepository, RulesService],
})
export class RulesModule {}
```

Then generate the migration (`npm run migration:generate -- src/database/migrations/AddRules`),
review it and commit it with the code.

Writes that span several repositories run in one transaction with `repository.with(manager)`:

```ts
await dataSource.transaction(async (manager) => {
  await rules.with(manager).create(...);
  await addresses.with(manager).create(...);
});
```

## Tests

```bash
npm test
```

Unit tests (`src/**/*.spec.ts`), no database needed.

```bash
npm run test:e2e
```

End-to-end tests (`test/*.e2e-spec.ts`): build the app, apply the migrations to a fresh
database and call every CRUD route over HTTP with tokens from a fake Keycloak (real token
verification). They need the PostgreSQL server of `.env`, whose user may create databases,
and use database `FIRE_E2E_DB_NAME` (default `fire_e2e`), **which they wipe**.

Besides the CRUD suites, `test/errors.e2e-spec.ts` checks the Problem Details contract and
`test/security.e2e-spec.ts` the security behaviour: forged, expired and misdirected tokens,
every route of `openapi.json` closed to anonymous callers, roles and ownership, mass
assignment, injection in search and sort, and the security headers.

## Keycloak setup expected by the API

In realm `fire`:

- Client `fire-api`: represents this API. Its client roles are read as the caller's roles,
  together with the realm roles. Roles used: `rule-admin`, `ip-register`.
- Frontend clients (`fire-web`, and `fire-swagger` for Swagger UI): public clients with
  authorization code + PKCE, plus an **audience mapper** that adds `fire-api` to the
  access token's `aud`. Without it the API answers 401.
- `FIRE_AUTH_ISSUER` must equal the `iss` claim, i.e. the realm URL as browsers see it
  (`AUTH_HOSTNAME` + `/realms/fire`). `FIRE_AUTH_JWKS_URL` may use an internal URL.
