import type { AuthUser, Problem, Rule, RuleAddress } from '../api/generated';

export const users = {
  admin: {
    id: 'user-admin',
    username: 'ada',
    email: null,
    name: 'Ada Admin',
    roles: ['rule-admin'],
  },
  registrar: {
    id: 'user-reg-1',
    username: 'rob',
    email: null,
    name: 'Rob Registrar',
    roles: ['ip-register'],
  },
  viewer: {
    id: 'user-viewer',
    username: 'val',
    email: null,
    name: 'Val Viewer',
    roles: [],
  },
} satisfies Record<string, AuthUser>;

const audit = {
  createdBy: { id: 'user-admin', username: 'ada', displayName: 'Ada Admin' },
  createdOn: '2026-12-01T10:00:00.000Z',
  updatedBy: { id: 'user-admin', username: 'ada', displayName: 'Ada Admin' },
  updatedOn: '2026-12-01T10:00:00.000Z',
  version: 1,
};

export function aRule(overrides: Partial<Rule> = {}): Rule {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    displayName: 'Web server',
    description: null,
    enabled: true,
    direction: 'inbound',
    action: 'allow',
    program: null,
    service: null,
    protocol: 'tcp',
    localPorts: ['443'],
    remotePorts: [],
    icmpTypes: [],
    localAddressMode: 'any',
    remoteAddressMode: 'specific',
    profiles: [],
    interfaceTypes: [],
    edgeTraversal: 'block',
    ...audit,
    ...overrides,
  };
}

export function anAddress(overrides: Partial<RuleAddress> = {}): RuleAddress {
  return {
    id: '22222222-2222-4222-8222-222222222222',
    ruleId: '11111111-1111-4111-8111-111111111111',
    ruleDisplayName: 'Web server',
    side: 'remote',
    address: '203.0.113.10',
    kind: 'ip',
    ...audit,
    ...overrides,
  };
}

export function page<T>(items: T[]) {
  return { items, page: 1, limit: 20, total: items.length };
}

export function problem(
  status: number,
  code: string,
  detail: string,
  extra: Partial<Problem> = {},
): Problem {
  return {
    type: 'about:blank',
    title: 'Error',
    status,
    detail,
    instance: '/api/x',
    code,
    requestId: 'req-test',
    ...extra,
  };
}
