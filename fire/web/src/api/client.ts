import type { UserManager } from 'oidc-client-ts';
import { ApiError } from './api-error';
import { client } from './generated/client.gen';

/**
 * Configures the generated client once, at start:
 *
 * - base URL from the app config;
 * - `Authorization: Bearer <access token>` on every operation the API
 *   documents as secured (all but the health probes);
 * - every failure rejects with an `ApiError` (Problem Details or network);
 * - a 401 means the session is gone: sign in again, back to this page.
 */
export function configureApiClient(baseUrl: string, users: UserManager): void {
  client.setConfig({
    baseUrl,
    throwOnError: true,
    auth: async () => (await users.getUser())?.access_token,
  });

  client.interceptors.error.use((error, response) => {
    const apiError = ApiError.from(error, response);
    if (apiError.status === 401 && mayRedirectToSignIn()) {
      void users.signinRedirect({ state: currentPath() });
    }
    return apiError;
  });
}

const REDIRECT_KEY = 'fire.signin-redirect-at';
const REDIRECT_COOLDOWN_MS = 30_000;

/**
 * At most one automatic sign-in per 30 s: if the API still refuses a fresh
 * token (e.g. a Keycloak client misconfigured), show the error instead of
 * bouncing between the app and Keycloak forever.
 */
function mayRedirectToSignIn(now = Date.now()): boolean {
  const last = Number(sessionStorage.getItem(REDIRECT_KEY) ?? 0);
  if (now - last < REDIRECT_COOLDOWN_MS) return false;
  sessionStorage.setItem(REDIRECT_KEY, String(now));
  return true;
}

export function currentPath(): string {
  const { pathname, search, hash } = window.location;
  return `${pathname}${search}${hash}`;
}

/**
 * A path to return to after sign-in, kept only if it stays on this app:
 * `//evil.test` or `https://evil.test` would be an open redirect.
 */
export function safeReturnPath(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/')) return '/';
  if (value.startsWith('//') || value.startsWith('/\\')) return '/';
  try {
    const url = new URL(value, window.location.origin);
    if (url.origin !== window.location.origin) return '/';
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return '/';
  }
}
