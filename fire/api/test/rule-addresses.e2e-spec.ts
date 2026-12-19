import { createTestApp, users, type TestContext } from './support/test-app.js';

describe('Rule addresses API (/api/rule-addresses)', () => {
  let t: TestContext;
  let ruleId: string;
  let anyScopeRuleId: string;

  beforeAll(async () => {
    t = await createTestApp();
    const base = {
      direction: 'inbound',
      action: 'allow',
      protocol: 'tcp',
      localPorts: ['3389'],
    };
    ruleId = (
      await t
        .as(users.admin)
        .post('/api/rules')
        .send({
          ...base,
          displayName: 'RDP',
          remoteAddressMode: 'specific',
          localAddressMode: 'specific',
        })
        .expect(201)
    ).body.id;
    anyScopeRuleId = (
      await t
        .as(users.admin)
        .post('/api/rules')
        .send({ ...base, displayName: 'Open' })
        .expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await t.close();
  });

  const add = (user: (typeof users)[keyof typeof users], body: object) =>
    t.as(user).post('/api/rule-addresses').send(body);

  describe('POST', () => {
    it.each([
      ['203.0.113.10', 'ip', '203.0.113.10'],
      ['10.0.0.7/24', 'subnet', '10.0.0.0/24'],
      ['172.16.0.0/255.255.0.0', 'subnet', '172.16.0.0/16'],
      ['192.168.1.10-192.168.1.20', 'range', '192.168.1.10-192.168.1.20'],
      ['2001:DB8:0::1', 'ip', '2001:db8::1'],
    ])('registers %s as a %s, stored as %s', async (address, kind, stored) => {
      const res = await add(users.registrar, { ruleId, address }).expect(201);
      expect(res.headers.location).toBe(`/api/rule-addresses/${res.body.id}`);
      expect(res.body).toMatchObject({
        ruleId,
        ruleDisplayName: 'RDP',
        side: 'remote',
        address: stored,
        kind,
        createdBy: {
          id: users.registrar.sub,
          username: 'rob',
          displayName: 'Rob Registrar',
        },
      });
    });

    it('answers 409 for the same address written differently', async () => {
      await add(users.otherRegistrar, {
        ruleId,
        address: '203.0.113.10/32',
      }).expect(409);
    });

    it('allows the same address on the other side', async () => {
      await add(users.admin, {
        ruleId,
        side: 'local',
        address: '203.0.113.10',
      }).expect(201);
    });

    it.each([
      ['an invalid IP', { address: '256.1.1.1' }],
      ['a reversed range', { address: '10.0.0.9-10.0.0.1' }],
      ['"any" (use the rule scope instead)', { address: 'any' }],
      ['an unknown side', { address: '10.1.1.1', side: 'both' }],
      ['a malformed rule id', { address: '10.1.1.1', ruleId: 'abc' }],
      ['a Windows keyword', { address: 'LocalSubnet' }],
      [
        'a Windows keyword on the local side',
        { address: 'DNS', side: 'local' },
      ],
      ['a shell character', { address: '10.0.0.1;calc' }],
      ['a quote', { address: "10.0.0.1'" }],
      ['a line break', { address: '10.0.0.1\n10.0.0.2' }],
      ['an empty address', { address: '   ' }],
    ])('answers 400 for %s', async (_case, body) => {
      await add(users.registrar, { ruleId, ...body }).expect(400);
    });

    it('answers 422 for an unknown rule or a side whose scope is "any"', async () => {
      await add(users.registrar, {
        ruleId: '00000000-0000-4000-8000-000000000000',
        address: '10.1.1.1',
      }).expect(422);
      await add(users.registrar, {
        ruleId: anyScopeRuleId,
        address: '10.1.1.1',
      }).expect(422);
    });

    it('answers 403 for a user without ip-register or rule-admin', async () => {
      await add(users.viewer, { ruleId, address: '10.9.9.9' }).expect(403);
    });
  });

  describe('GET', () => {
    it("lists a rule's addresses with filters", async () => {
      const res = await t
        .as(users.viewer)
        .get(
          `/api/rule-addresses?ruleId=${ruleId}&side=remote&sort=address&limit=100`,
        )
        .expect(200);
      expect(res.body.total).toBe(5);
      expect(
        res.body.items.every((a: { side: string }) => a.side === 'remote'),
      ).toBe(true);
    });

    it("lists only the caller's addresses with mine=true", async () => {
      const res = await t
        .as(users.admin)
        .get('/api/rule-addresses?mine=true')
        .expect(200);
      expect(res.body.items.map((a: { address: string }) => a.address)).toEqual(
        ['203.0.113.10'],
      );
    });

    it('searches by part of the address, refusing SQL and LIKE characters', async () => {
      const found = await t
        .as(users.viewer)
        .get(`/api/rule-addresses?ruleId=${ruleId}&search=192.168&sort=address`)
        .expect(200);
      expect(
        found.body.items.map((a: { address: string }) => a.address),
      ).toEqual(['192.168.1.10-192.168.1.20']);
      // Only address characters are searchable: SQL and LIKE ones are refused.
      for (const search of ['%', '_', "' OR '1'='1"]) {
        await t
          .as(users.viewer)
          .get(`/api/rule-addresses?search=${encodeURIComponent(search)}`)
          .expect(400);
      }
    });

    it('gets one address, or 404', async () => {
      const { body } = await t
        .as(users.viewer)
        .get(`/api/rule-addresses?ruleId=${ruleId}&limit=1`);
      const [first] = body.items;
      await t
        .as(users.viewer)
        .get(`/api/rule-addresses/${first.id}`)
        .expect(200);
      await t
        .as(users.viewer)
        .get('/api/rule-addresses/00000000-0000-4000-8000-000000000000')
        .expect(404);
    });
  });

  describe('PATCH and DELETE', () => {
    let ownId: string;

    beforeEach(async () => {
      const address = `10.50.0.${Math.floor(Math.random() * 250) + 1}`;
      ownId = (await add(users.registrar, { ruleId, address }).expect(201)).body
        .id;
    });

    it('lets the owner change their address, normalizing it', async () => {
      const res = await t
        .as(users.registrar)
        .patch(`/api/rule-addresses/${ownId}`)
        .send({ address: '10.60.0.0/255.255.255.0' })
        .expect(200);
      expect(res.body).toMatchObject({
        address: '10.60.0.0/24',
        kind: 'subnet',
        version: 2,
      });
    });

    it('refuses a keyword through a PATCH', async () => {
      const res = await t
        .as(users.registrar)
        .patch(`/api/rule-addresses/${ownId}`)
        .send({ address: 'LocalSubnet' })
        .expect(400);
      expect(res.body.errors).toEqual([
        expect.objectContaining({ field: 'address' }),
      ]);
    });

    it("rejects moving an address to a rule's field it does not have", async () => {
      await t
        .as(users.registrar)
        .patch(`/api/rule-addresses/${ownId}`)
        .send({ ruleId: anyScopeRuleId })
        .expect(400);
    });

    it('stops registrars from changing or removing addresses of others', async () => {
      await t
        .as(users.otherRegistrar)
        .patch(`/api/rule-addresses/${ownId}`)
        .send({ side: 'local' })
        .expect(403);
      await t
        .as(users.otherRegistrar)
        .delete(`/api/rule-addresses/${ownId}`)
        .expect(403);
    });

    it('lets the owner and rule admins remove addresses', async () => {
      await t
        .as(users.registrar)
        .delete(`/api/rule-addresses/${ownId}`)
        .expect(204);
      await t
        .as(users.registrar)
        .delete(`/api/rule-addresses/${ownId}`)
        .expect(404);

      const other = (
        await add(users.otherRegistrar, {
          ruleId,
          address: '10.70.0.1',
        }).expect(201)
      ).body.id;
      await t
        .as(users.admin)
        .delete(`/api/rule-addresses/${other}`)
        .expect(204);
    });

    it('answers 412 for a stale If-Match', async () => {
      await t
        .as(users.registrar)
        .delete(`/api/rule-addresses/${ownId}`)
        .set('If-Match', '"5"')
        .expect(412);
    });
  });

  it("deletes a rule's addresses with the rule", async () => {
    await t.as(users.admin).delete(`/api/rules/${ruleId}`).expect(204);
    const res = await t
      .as(users.viewer)
      .get(`/api/rule-addresses?ruleId=${ruleId}`)
      .expect(200);
    expect(res.body.total).toBe(0);
  });
});
