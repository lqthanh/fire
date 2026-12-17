import { StandardSchemaValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';

/** HTTP behaviour shared by the server (main.ts) and the e2e tests. */
export function configureApp(app: NestExpressApplication): void {
  // ETags are resource versions set by the CRUD controllers, not hashes of the body.
  app.set('etag', false);
  app.setGlobalPrefix('api', { exclude: ['health', 'ready'] });
  app.enableShutdownHooks();
  // Validates every parameter declared with `{ schema }` (Zod); failures are 400.
  app.useGlobalPipes(new StandardSchemaValidationPipe());
}
