import type { AuthUser } from './auth-user.js';
import { RolePolicy } from './role.policy.js';

describe('RolePolicy', () => {
  const policy = new RolePolicy();
  const user: AuthUser = {
    id: 'u',
    username: 'u',
    email: null,
    name: null,
    roles: ['exec'],
  };

  it('allows a user holding one of the roles', () => {
    expect(policy.hasAnyRole(user, ['admin', 'exec'])).toBe(true);
  });

  it('denies a user holding none of them', () => {
    expect(policy.hasAnyRole(user, ['admin'])).toBe(false);
  });

  it('allows any signed-in user for an empty list, never a guest', () => {
    expect(policy.hasAnyRole(user, [])).toBe(true);
    expect(policy.hasAnyRole(null, [])).toBe(false);
  });
});
