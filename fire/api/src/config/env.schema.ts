import { z } from 'zod';

const booleanString = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

const commaSeparatedList = z
  .string()
  .default('')
  .transform((value) =>
    value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  );

/**
 * Every environment variable the app reads. Validated once at startup
 * (ConfigModule) and by the TypeORM CLI (data-source.ts), so a missing or
 * malformed value stops the process before it serves anything.
 */
export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),

  // HTTP
  FIRE_API_PORT: z.coerce.number().int().positive().default(3000),
  FIRE_API_CORS_ORIGINS: commaSeparatedList,
  FIRE_API_SWAGGER_ENABLED: booleanString,

  // Database (fire-db)
  FIRE_DB_HOST: z.string().min(1).default('localhost'),
  FIRE_DB_PORT: z.coerce.number().int().positive().default(5432),
  FIRE_DB_NAME: z.string().min(1).default('fire'),
  FIRE_DB_USER: z.string().min(1).default('fire'),
  FIRE_DB_PASSWORD: z.string().min(1),
  FIRE_DB_MIGRATIONS_RUN: booleanString,
  FIRE_DB_LOGGING: booleanString,

  // Authentication (Keycloak, realm used by FIRE)
  /** Must equal the `iss` claim of the tokens, i.e. the public URL of the realm. */
  FIRE_AUTH_ISSUER: z.url(),
  /** Where this service fetches the realm's signing keys; may be an internal URL. */
  FIRE_AUTH_JWKS_URL: z.url(),
  /** Expected `aud` claim: the Keycloak client that represents this API. */
  FIRE_AUTH_AUDIENCE: z.string().min(1).default('fire-api'),
  /** Optional public client used by Swagger UI to sign in (authorization code + PKCE). */
  FIRE_AUTH_SWAGGER_CLIENT_ID: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;
