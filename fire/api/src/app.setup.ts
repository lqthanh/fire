import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { ProblemDetailsFilter } from './common/http/problem-details.filter.js';
import { requestId } from './common/http/request-id.js';
import { AppValidationPipe } from './common/http/validation.pipe.js';

/** Largest JSON body accepted; bigger ones get 413. */
export const BODY_LIMIT = '100kb';

/** Routes live under /api, except the probes. */
export function applyRoutePrefix(app: NestExpressApplication): void {
  app.setGlobalPrefix('api', { exclude: ['health', 'ready'] });
}

/** HTTP behaviour shared by the server (main.ts) and the e2e tests. */
export function configureApp(app: NestExpressApplication): void {
  // First, so every response (401/403 included) carries X-Request-Id.
  app.use(requestId);
  // Security headers. The API only serves JSON and Swagger UI; Swagger UI
  // runs an inline bootstrap script, hence 'unsafe-inline' for scripts.
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          'script-src': ["'self'", "'unsafe-inline'"],
          // The OAuth2 sign-in of Swagger UI posts to Keycloak.
          'connect-src': ["'self'", 'http:', 'https:'],
          'form-action': ["'self'", 'http:', 'https:'],
        },
      },
    }),
  );
  app.useBodyParser('json', { limit: BODY_LIMIT });
  // ETags are resource versions set by the CRUD controllers, not hashes of the body.
  app.set('etag', false);
  applyRoutePrefix(app);
  app.enableShutdownHooks();
  // Validates every parameter declared with `{ schema }` (Zod); failures are
  // 400 with one entry per invalid field.
  app.useGlobalPipes(new AppValidationPipe());
  // Every error is answered as Problem Details (application/problem+json).
  app.useGlobalFilters(new ProblemDetailsFilter());
}
