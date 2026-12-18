/** Test users of the fake Keycloak, the same as fire-api's e2e users. */
export const users = {
  admin: {
    sub: 'user-admin',
    username: 'ada',
    name: 'Ada Admin',
    roles: ['rule-admin'],
  },
  registrar: {
    sub: 'user-reg-1',
    username: 'rob',
    name: 'Rob Registrar',
    roles: ['ip-register'],
  },
  otherRegistrar: {
    sub: 'user-reg-2',
    username: 'rita',
    name: 'Rita Registrar',
    roles: ['ip-register'],
  },
  viewer: {
    sub: 'user-viewer',
    username: 'val',
    name: 'Val Viewer',
    roles: [] as string[],
  },
};

export type TestUser = (typeof users)[keyof typeof users];
