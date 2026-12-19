import { createTestApp, users, type TestContext } from './support/test-app.js';

const inbound = {
  displayName: 'Web server',
  direction: 'inbound',
  action: 'allow',
  protocol: 'tcp',
  localPorts: ['443', '80'],
};

describe('Rules API (/api/rules)', () => {
  let t: TestContext;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  describe('authentication and roles', () => {
    it('answers 401 without a token', async () => {
      await t.as().get('/api/rules').expect(401);
    });

    it('lets any signed-in user read', async () => {
      await t.as(users.viewer).get('/api/rules').expect(200);
    });

    it('answers 403 when a user without rule-admin writes', async () => {
      await t.as(users.viewer).post('/api/rules').send(inbound).expect(403);
      await t.as(users.registrar).post('/api/rules').send(inbound).expect(403);
    });
  });

  describe('POST /api/rules', () => {
    it('creates a rule with defaults, Location, ETag and audit names', async () => {
      const res = await t
        .as(users.admin)
        .post('/api/rules')
        .send(inbound)
        .expect(201);

      expect(res.headers.location).toBe(`/api/rules/${res.body.id}`);
      expect(res.headers.etag).toBe('"1"');
      expect(res.body).toMatchObject({
        displayName: 'Web server',
        description: null,
        enabled: true,
        direction: 'inbound',
        action: 'allow',
        protocol: 'tcp',
        localPorts: ['443', '80'],
        remotePorts: [],
        localAddressMode: 'any',
        remoteAddressMode: 'any',
        profiles: [],
        interfaceTypes: [],
        edgeTraversal: 'block',
        version: 1,
        createdBy: {
          id: users.admin.sub,
          username: 'ada',
          displayName: 'Ada Admin',
        },
        updatedBy: {
          id: users.admin.sub,
          username: 'ada',
          displayName: 'Ada Admin',
        },
      });
    });

    it('accepts names in any script and stores them in NFC', async () => {
      const res = await t
        .as(users.admin)
        .post('/api/rules')
        .send({
          ...inbound,
          // "Máy chủ" with a combining acute accent (NFD).
          displayName: 'Ma\u0301y chu\u0309 game (EU-1) #2',
          description: 'Line one\r\nLine two\twith a tab',
        })
        .expect(201);
      expect(res.body.displayName).toBe(
        'Máy chủ game (EU-1) #2'.normalize('NFC'),
      );
      expect(res.body.description).toBe('Line one\nLine two\twith a tab');
    });

    it('normalizes ports and lists', async () => {
      const res = await t
        .as(users.admin)
        .post('/api/rules')
        .send({
          displayName: 'Normalized',
          direction: 'inbound',
          action: 'block',
          protocol: 'udp',
          localPorts: ['0053', '5000 - 5010', '7-7', '53'],
          profiles: ['domain', 'public', 'domain'],
          description: '   ',
        })
        .expect(201);
      expect(res.body).toMatchObject({
        protocol: 'udp',
        localPorts: ['53', '5000-5010', '7'],
        profiles: ['domain', 'public'],
        description: null,
      });
    });

    it.each([
      ['an unknown field', { ...inbound, displayName: 'x1', id: 'abc' }],
      [
        'a program (rules apply to all programs)',
        { ...inbound, displayName: 'x1p', program: 'C:\\app.exe' },
      ],
      [
        'a service (rules apply to all services)',
        { ...inbound, displayName: 'x1s', service: 'Spooler' },
      ],
      ['a missing direction', { displayName: 'x2', action: 'allow' }],
      [
        'an invalid enum value',
        { ...inbound, displayName: 'x3', action: 'deny' },
      ],
      [
        'an out-of-range port',
        { ...inbound, displayName: 'x4', localPorts: ['70000'] },
      ],
      [
        'a reversed port range',
        { ...inbound, displayName: 'x5', localPorts: ['90-80'] },
      ],
      [
        'a Windows port keyword (ports are typed as numbers)',
        { ...inbound, displayName: 'x5b', localPorts: ['RPC'] },
      ],
      [
        'a missing protocol',
        { ...inbound, displayName: 'x6', protocol: undefined },
      ],
      ['protocol any', { ...inbound, displayName: 'x6a', protocol: 'any' }],
      [
        'protocol icmpv4',
        { ...inbound, displayName: 'x6b', protocol: 'icmpv4' },
      ],
      ['a protocol number', { ...inbound, displayName: 'x6c', protocol: '6' }],
      [
        'ICMP types (not supported)',
        { ...inbound, displayName: 'x7', icmpTypes: ['8'] },
      ],
      [
        'edge traversal on an outbound rule',
        {
          displayName: 'x8',
          direction: 'outbound',
          action: 'allow',
          edgeTraversal: 'allow',
        },
      ],
      ['an empty display name', { ...inbound, displayName: ' ' }],
      ['a quote in the display name', { ...inbound, displayName: "Web 'x'" }],
    ])('answers 400 for %s', async (_case, body) => {
      const res = await t
        .as(users.admin)
        .post('/api/rules')
        .send(body)
        .expect(400);
      expect(res.body.code).toBe('validation_failed');
      expect(res.body.errors.length).toBeGreaterThan(0);
    });

    it('answers 409 for a duplicate display name', async () => {
      await t
        .as(users.admin)
        .post('/api/rules')
        .send({ ...inbound, displayName: 'Dup' })
        .expect(201);
      await t
        .as(users.admin)
        .post('/api/rules')
        .send({ ...inbound, displayName: 'Dup' })
        .expect(409);
    });
  });

  describe('GET /api/rules and /api/rules/:id', () => {
    beforeAll(async () => {
      for (const [displayName, direction, action, enabled] of [
        ['List A', 'inbound', 'allow', true],
        ['List B', 'outbound', 'block', false],
        ['List C', 'outbound', 'allow', true],
      ] as const) {
        await t
          .as(users.admin)
          .post('/api/rules')
          .send({ displayName, direction, action, enabled, protocol: 'tcp' })
          .expect(201);
      }
    });

    it('pages and sorts', async () => {
      const res = await t
        .as(users.viewer)
        .get('/api/rules?search=list&sort=-displayName&page=1&limit=2')
        .expect(200);
      expect(res.body).toMatchObject({ page: 1, limit: 2, total: 3 });
      expect(
        res.body.items.map((r: { displayName: string }) => r.displayName),
      ).toEqual(['List C', 'List B']);

      const page2 = await t
        .as(users.viewer)
        .get('/api/rules?search=list&sort=-displayName&page=2&limit=2');
      expect(
        page2.body.items.map((r: { displayName: string }) => r.displayName),
      ).toEqual(['List A']);
    });

    it('filters by direction, action and enabled', async () => {
      const res = await t
        .as(users.viewer)
        .get(
          '/api/rules?search=list&direction=outbound&action=allow&enabled=true',
        )
        .expect(200);
      expect(
        res.body.items.map((r: { displayName: string }) => r.displayName),
      ).toEqual(['List C']);
    });

    it('refuses a search with characters a name cannot have', async () => {
      await t.as(users.viewer).get('/api/rules?search=%25').expect(400);
    });

    it('answers 400 for invalid query parameters', async () => {
      await t.as(users.viewer).get('/api/rules?sort=version').expect(400);
      await t.as(users.viewer).get('/api/rules?limit=500').expect(400);
      await t.as(users.viewer).get('/api/rules?direction=sideways').expect(400);
    });

    it('gets one rule with its ETag', async () => {
      const created = await t
        .as(users.admin)
        .post('/api/rules')
        .send({ ...inbound, displayName: 'Get me' });
      const res = await t
        .as(users.viewer)
        .get(`/api/rules/${created.body.id}`)
        .expect(200);
      expect(res.headers.etag).toBe('"1"');
      expect(res.body).toEqual(created.body);
    });

    it('answers 400 for a malformed id and 404 for an unknown one', async () => {
      await t.as(users.viewer).get('/api/rules/not-a-uuid').expect(400);
      await t
        .as(users.viewer)
        .get('/api/rules/00000000-0000-4000-8000-000000000000')
        .expect(404);
    });
  });

  describe('PATCH /api/rules/:id', () => {
    let id: string;

    beforeEach(async () => {
      const name = `Patch ${Math.random()}`;
      id = (
        await t
          .as(users.admin)
          .post('/api/rules')
          .send({ ...inbound, displayName: name })
      ).body.id;
    });

    it('updates only the fields sent and bumps the version', async () => {
      const res = await t
        .as(users.admin)
        .patch(`/api/rules/${id}`)
        .set('If-Match', '"1"')
        .send({ enabled: false, remoteAddressMode: 'specific' })
        .expect(200);
      expect(res.headers.etag).toBe('"2"');
      expect(res.body).toMatchObject({
        enabled: false,
        remoteAddressMode: 'specific',
        protocol: 'tcp',
        localPorts: ['443', '80'],
        edgeTraversal: 'block',
        version: 2,
      });
    });

    it('answers 412 for a stale If-Match', async () => {
      await t
        .as(users.admin)
        .patch(`/api/rules/${id}`)
        .send({ enabled: false })
        .expect(200);
      await t
        .as(users.admin)
        .patch(`/api/rules/${id}`)
        .set('If-Match', '"1"')
        .send({ enabled: true })
        .expect(412);
    });

    it('checks cross-field rules against the stored row', async () => {
      await t
        .as(users.admin)
        .patch(`/api/rules/${id}`)
        .send({ edgeTraversal: 'allow' })
        .expect(200);
      // Edge traversal is set: switching the direction alone would leave it invalid.
      const res = await t
        .as(users.admin)
        .patch(`/api/rules/${id}`)
        .send({ direction: 'outbound' })
        .expect(400);
      expect(res.body.errors).toContainEqual({
        location: 'body',
        field: 'edgeTraversal',
        message: 'Edge traversal applies to inbound rules only',
      });
      await t
        .as(users.admin)
        .patch(`/api/rules/${id}`)
        .send({ direction: 'outbound', edgeTraversal: 'block' })
        .expect(200);
    });

    it('only switches between tcp and udp', async () => {
      await t
        .as(users.admin)
        .patch(`/api/rules/${id}`)
        .send({ protocol: 'icmpv4' })
        .expect(400);
      const res = await t
        .as(users.admin)
        .patch(`/api/rules/${id}`)
        .send({ protocol: 'udp' })
        .expect(200);
      expect(res.body.protocol).toBe('udp');
    });

    it('answers 400 for an empty body or null, 403 without the role, 404 when missing', async () => {
      await t.as(users.admin).patch(`/api/rules/${id}`).send({}).expect(400);
      await t
        .as(users.admin)
        .patch(`/api/rules/${id}`)
        .send({ displayName: null })
        .expect(400);
      await t
        .as(users.registrar)
        .patch(`/api/rules/${id}`)
        .send({ enabled: false })
        .expect(403);
      await t
        .as(users.admin)
        .patch('/api/rules/00000000-0000-4000-8000-000000000000')
        .send({ enabled: false })
        .expect(404);
    });

    it('answers 409 when renaming to an existing display name', async () => {
      await t
        .as(users.admin)
        .post('/api/rules')
        .send({ ...inbound, displayName: 'Taken' });
      await t
        .as(users.admin)
        .patch(`/api/rules/${id}`)
        .send({ displayName: 'Taken' })
        .expect(409);
    });
  });

  describe('DELETE /api/rules/:id', () => {
    it('deletes with 204, then answers 404', async () => {
      const { body } = await t
        .as(users.admin)
        .post('/api/rules')
        .send({ ...inbound, displayName: 'Delete me' });
      await t.as(users.viewer).delete(`/api/rules/${body.id}`).expect(403);
      await t
        .as(users.admin)
        .delete(`/api/rules/${body.id}`)
        .set('If-Match', '"2"')
        .expect(412);
      await t
        .as(users.admin)
        .delete(`/api/rules/${body.id}`)
        .set('If-Match', '"1"')
        .expect(204);
      await t.as(users.admin).delete(`/api/rules/${body.id}`).expect(404);
      await t.as(users.viewer).get(`/api/rules/${body.id}`).expect(404);
    });
  });
});
