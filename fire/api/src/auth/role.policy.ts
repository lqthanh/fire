import { Policy } from '@nestjs/authorization';
import type { AuthUser } from './auth-user.js';

/**
 * Role checks against the caller's Keycloak roles (realm roles plus the
 * `fire-api` client roles). Used on routes with
 * `@Can(RolePolicy, 'hasAnyRole', () => [['rule-admin']])`.
 */
@Policy()
export class RolePolicy {
  /** True when the caller holds at least one of `roles`; an empty list allows any signed-in user. */
  hasAnyRole(user: AuthUser | null, roles: readonly string[]): boolean {
    if (!user) return false;
    return (
      roles.length === 0 || roles.some((role) => user.roles.includes(role))
    );
  }
}
