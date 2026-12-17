import { toAuthUser } from './keycloak-jwt.provider.js';

describe('toAuthUser', () => {
  it('maps an access token to the user, merging realm and API client roles', () => {
    expect(
      toAuthUser(
        {
          sub: 'user-1',
          typ: 'Bearer',
          preferred_username: 'alice',
          email: 'alice@example.com',
          name: 'Alice',
          realm_access: { roles: ['offline_access', 'exec'] },
          resource_access: {
            'fire-api': { roles: ['exec', 'rule-admin'] },
            account: { roles: ['manage-account'] },
          },
        },
        'fire-api',
      ),
    ).toEqual({
      id: 'user-1',
      username: 'alice',
      email: 'alice@example.com',
      name: 'Alice',
      roles: ['offline_access', 'exec', 'rule-admin'],
    });
  });

  it('rejects tokens that are not access tokens', () => {
    expect(toAuthUser({ sub: 'user-1', typ: 'ID' }, 'fire-api')).toBeNull();
    expect(
      toAuthUser({ sub: 'user-1', typ: 'Refresh' }, 'fire-api'),
    ).toBeNull();
  });

  it('rejects tokens without a subject', () => {
    expect(toAuthUser({ typ: 'Bearer' }, 'fire-api')).toBeNull();
  });
});
