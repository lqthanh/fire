import { z } from 'zod';

declare global {
  interface Window {
    /** Set by /config.js (see public/config.js and the Docker entrypoint). */
    __FIRE_CONFIG__?: Partial<Record<keyof AppConfig, string>>;
  }
}

const configSchema = z.object({
  /** fire-api base URL without a trailing slash; '' = same origin. */
  apiUrl: z
    .union([z.literal(''), z.url()])
    .transform((url) => url.replace(/\/+$/, '')),
  /** Keycloak realm URL (OIDC issuer). */
  authAuthority: z.url(),
  /** Public Keycloak client id of this app. */
  authClientId: z.string().min(1),
});

export type AppConfig = z.infer<typeof configSchema>;

/**
 * Settings read once at start: /config.js (runtime, per deployment) wins over
 * the VITE_* values baked in at build time. Invalid settings stop the app
 * with a clear message rather than failing on the first request.
 */
export function loadConfig(
  runtime = window.__FIRE_CONFIG__ ?? {},
  build: Record<string, string | undefined> = import.meta.env,
): AppConfig {
  const result = configSchema.safeParse({
    apiUrl: runtime.apiUrl ?? build.VITE_API_URL ?? '',
    authAuthority: runtime.authAuthority ?? build.VITE_AUTH_AUTHORITY,
    authClientId: runtime.authClientId ?? build.VITE_AUTH_CLIENT_ID,
  });
  if (!result.success) {
    throw new Error(
      `Invalid app configuration: ${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}
