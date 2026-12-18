import { useQuery } from '@tanstack/react-query';
import { getCurrentUserOptions } from '../api/generated/@tanstack/react-query.gen';
import type { AuthUser, RuleAddress } from '../api/generated';

/** Keycloak client roles of fire-api (see fire/api/src/rules/roles.ts). */
export const ROLES = {
  ruleAdmin: 'rule-admin',
  ipRegister: 'ip-register',
} as const;

export function useCurrentUser() {
  return useQuery({ ...getCurrentUserOptions(), staleTime: 5 * 60_000 });
}

export interface Permissions {
  canManageRules: boolean;
  canRegisterAddresses: boolean;
  canChangeAddress: (address: Pick<RuleAddress, 'createdBy'>) => boolean;
}

/**
 * What the UI offers the user. Only a convenience: the API enforces the same
 * rules and answers 403 whatever the UI shows.
 */
export function permissionsOf(user: AuthUser | undefined): Permissions {
  const roles = new Set(user?.roles ?? []);
  const admin = roles.has(ROLES.ruleAdmin);
  const registrar = admin || roles.has(ROLES.ipRegister);
  return {
    canManageRules: admin,
    canRegisterAddresses: registrar,
    canChangeAddress: (address) =>
      admin || (registrar && address.createdBy?.id === user?.id),
  };
}

export function usePermissions(): Permissions {
  return permissionsOf(useCurrentUser().data);
}
