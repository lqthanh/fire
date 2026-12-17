import { ConsoleLogger, StandardSchemaValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import type { Env } from './config/env.schema.js';
import { setupSwagger } from './swagger.js';

const production = process.env.NODE_ENV === 'production';

const app = await NestFactory.create<NestExpressApplication>(AppModule, {
  logger: new ConsoleLogger({
    json: production,
    redact: ['password', 'authorization'],
  }),
});

const config = app.get<ConfigService<Env, true>>(ConfigService);
const env = {
  port: config.get('FIRE_API_PORT', { infer: true }),
  corsOrigins: config.get('FIRE_API_CORS_ORIGINS', { infer: true }),
  swaggerEnabled: config.get('FIRE_API_SWAGGER_ENABLED', { infer: true }),
};

// ETags are resource versions set by the CRUD controllers, not hashes of the body.
app.set('etag', false);
app.setGlobalPrefix('api', { exclude: ['health', 'ready'] });
app.enableShutdownHooks();
// Validates every parameter declared with `{ schema }` (Zod); failures are 400.
app.useGlobalPipes(new StandardSchemaValidationPipe());
if (env.corsOrigins.length > 0) {
  app.enableCors({ origin: env.corsOrigins });
}
if (env.swaggerEnabled) {
  setupSwagger(app, {
    FIRE_AUTH_ISSUER: config.get('FIRE_AUTH_ISSUER', { infer: true }),
    FIRE_AUTH_SWAGGER_CLIENT_ID: config.get('FIRE_AUTH_SWAGGER_CLIENT_ID', {
      infer: true,
    }),
  });
}

await app.listen(env.port, '0.0.0.0');
