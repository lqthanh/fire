/**
 * Writes the OpenAPI document to openapi.json (`npm run openapi`), the
 * contract fire-web generates its API client from. Builds the module graph
 * in preview mode: no database or Keycloak is needed.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';

// Placeholders: ConfigModule validates the environment on import.
process.env.FIRE_DB_PASSWORD ??= 'unused';
process.env.FIRE_AUTH_ISSUER ??= 'http://localhost:41412/realms/fire';
process.env.FIRE_AUTH_JWKS_URL ??= 'http://localhost:41412/unused';

const { AppModule } = await import('./app.module.js');
const { applyRoutePrefix } = await import('./app.setup.js');
const { createOpenApiDocument } = await import('./swagger.js');

const app = await NestFactory.create<NestExpressApplication>(AppModule, {
  preview: true,
  logger: ['error'],
});
applyRoutePrefix(app);
const document = createOpenApiDocument(app, {
  FIRE_AUTH_ISSUER: process.env.FIRE_AUTH_ISSUER,
  FIRE_AUTH_SWAGGER_CLIENT_ID: undefined,
});
const target = resolve(import.meta.dirname, '..', 'openapi.json');
writeFileSync(target, `${JSON.stringify(document, null, 2)}\n`);
await app.close();
console.log(`Wrote ${target}`);
