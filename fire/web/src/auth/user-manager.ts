import {
  InMemoryWebStorage,
  UserManager,
  WebStorageStateStore,
} from 'oidc-client-ts';
import type { AppConfig } from '../config';

/**
 * OIDC sign-in with Keycloak: authorization code + PKCE, public client.
 *
 * Tokens are kept in memory only (never localStorage/sessionStorage), so a
 * script injected into the page can't read them from storage. Reloading the
 * page signs in again silently through Keycloak's SSO cookie. Access tokens
 * are renewed with the refresh token before they expire.
 */
export function createUserManager(config: AppConfig): UserManager {
  const origin = window.location.origin;
  return new UserManager({
    authority: config.authAuthority,
    client_id: config.authClientId,
    redirect_uri: `${origin}/`,
    post_logout_redirect_uri: `${origin}/`,
    scope: 'openid profile email',
    response_type: 'code',
    userStore: new WebStorageStateStore({ store: new InMemoryWebStorage() }),
    automaticSilentRenew: true,
    // No hidden-iframe session checks: they need third-party cookies.
    monitorSession: false,
  });
}
