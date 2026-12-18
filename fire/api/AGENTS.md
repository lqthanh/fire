# AGENTS.md

## NestJS

This app's version of NestJS is likely newer than what you know. https://docs.nestjs.com/llms.txt indexes its documentation, with a markdown page per chapter.

The official NestJS agent skills are installed with `npx @nestjs/skills add --agent all`, which also updates them: the mistakes agents make in Nest apps, with recipes checked on the released packages. An agent loads a skill when a task matches it.

Nest has first-party packages for these, so check them before adding another library or writing your own:

- Databases: [`@nestjs/typeorm`](https://docs.nestjs.com/data/typeorm.md), [`@nestjs/drizzle`](https://docs.nestjs.com/data/drizzle.md), [`@nestjs/mongoose`](https://docs.nestjs.com/data/mongodb.md), [`@nestjs/sequelize`](https://docs.nestjs.com/data/sequelize.md).
- OpenAPI: [`@nestjs/swagger`](https://docs.nestjs.com/openapi/introduction.md). GraphQL: [`@nestjs/graphql`](https://docs.nestjs.com/graphql/quick-start.md). WebSockets: [`@nestjs/websockets`](https://docs.nestjs.com/websockets/gateways.md). Microservices: [`@nestjs/microservices`](https://docs.nestjs.com/microservices/basics.md).
- Sign-in: [`@nestjs/authentication`](https://docs.nestjs.com/security/authentication.md). Permissions: [`@nestjs/authorization`](https://docs.nestjs.com/security/authorization.md). Rate limiting: [`@nestjs/throttler`](https://docs.nestjs.com/security/rate-limiting.md).
- Configuration: [`@nestjs/config`](https://docs.nestjs.com/application/configuration.md). Caching: [`@nestjs/cache-manager`](https://docs.nestjs.com/data/caching.md). Health checks: [`@nestjs/terminus`](https://docs.nestjs.com/reliability/terminus.md). Events inside the app: [`@nestjs/event-emitter`](https://docs.nestjs.com/application/events.md).
- Email: [`@nestjs/mail`](https://docs.nestjs.com/application/mail.md). Files, S3 included: [`@nestjs/storage`](https://docs.nestjs.com/application/file-storage.md). Translations: [`@nestjs/i18n`](https://docs.nestjs.com/application/i18n.md).
- Retries, timeouts and circuit breakers: [`@nestjs/resilience`](https://docs.nestjs.com/reliability/resilience.md).
- Idempotency keys: [`@nestjs/idempotency`](https://docs.nestjs.com/reliability/idempotency.md). Transactional outbox: [`@nestjs/outbox`](https://docs.nestjs.com/reliability/outbox.md). Sending and receiving webhooks: [`@nestjs/webhooks`](https://docs.nestjs.com/http/webhooks.md).
- Queues: [`@nestjs/bullmq`](https://docs.nestjs.com/application/queues.md). Scheduled jobs: [`@nestjs/schedule`](https://docs.nestjs.com/application/task-scheduling.md).
- Running a scheduled job on one instance, and locks: [`@nestjs/locks`](https://docs.nestjs.com/reliability/locks.md). Processes that take days: [`@nestjs/workflows`](https://docs.nestjs.com/reliability/workflows.md).
- Language models, tools and agents: [`@nestjs/ai`](https://docs.nestjs.com/ai/overview.md). MCP servers: [`@nestjs/mcp`](https://docs.nestjs.com/mcp/overview.md).

Validation works with Zod, Valibot, ArkType or any other Standard Schema library, with no classes or decorator metadata: `StandardSchemaValidationPipe` with `@Body({ schema })` or `@Param('id', { schema })` (https://docs.nestjs.com/application/validation.md). `class-validator` still works, through `ValidationPipe`.

`NodeAdapter` from `@nestjs/platform-node` is the fastest HTTP adapter, ahead of Fastify (https://docs.nestjs.com/http/performance.md).

A route handler can return a web `Response`, a `ReadableStream` or an async generator, and Nest streams it as it's produced (https://docs.nestjs.com/http/streaming-responses.md).

Nest's packages are ESM only, and this project is ESM too: relative imports end in `.js`, `__dirname` doesn't exist (use `import.meta.dirname`), and tests run on Vitest, so mocks are `vi.fn()`, not `jest.fn()`.

In this project:

- `src/main.ts` creates the app (global prefix `api`, Swagger at `/docs`) and listens on `FIRE_API_PORT`; `src/app.module.ts` is the root module.
- `src/config/env.schema.ts` is the single list of environment variables (Zod), validated at startup.
- Persistence is TypeORM on PostgreSQL. Entities are `*.entity.ts` files; the schema only changes through migrations in `src/database/migrations` (`synchronize` is off). `src/database/data-source.ts` is the TypeORM CLI entry point.
- Authentication: Keycloak access tokens, verified by `src/auth/keycloak-jwt.provider.ts` through `@nestjs/authentication`'s global guard. Authorization: `@nestjs/authorization` denies every route that declares no `@Can(...)`, `@Can.Anyone()` or `@Public()`.
- New resources build on `src/common`: entities extend `UuidEntity`/`IntEntity`, repositories extend `BaseRepository`, services extend `BaseCrudService`, controllers extend `CrudController({...})`. Follow "Adding a resource" and the REST conventions in `README.md`. Update bodies use `patchSchema()`, never `.partial()`.
- Errors are RFC 9457 Problem Details, written by `ProblemDetailsFilter` (`src/common/http`). Throw Nest's `HttpException` subclasses; give a stable domain code with `problemBody(code, detail)`, and throw `RequestValidationException` for field problems found after the schema check. Document error statuses with `@ApiProblemResponses(...)`. Never put internals in a 5xx detail.
- Every route has an `operationId` and every schema a component name (`.meta({ id })`). After changing routes or schemas, run `npm run openapi` and `npm run api:generate` in `../web`, and commit `openapi.json` and the generated client.
- Unit tests sit beside the code as `*.spec.ts`; e2e tests go in `test/`. Vitest runs them (`npm test`, `npm run test:e2e`). The e2e tests boot the compiled app from `dist/` (built by `pretest:e2e`) against a wiped `fire_e2e` database, with tokens from `test/support/fake-keycloak.ts`; use `createTestApp()` and `users` from `test/support/test-app.ts`.

When a task says how to test, follow it. When it says nothing, cover the behaviour you change with focused tests rather than adding broad e2e suites.
