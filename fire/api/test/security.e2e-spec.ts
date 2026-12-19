import { generateKeyPairSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createTestApp, users, type TestContext } from './support/test-app.js';

const inbound = {
  displayName: 'Sec web',
  direction: 'inbound',
  action: 'allow',
  protocol: 'tcp',
};

/**
 * Security checks of the API surface: token verification, access control,
 * injection, mass assignment and HTTP hardening.
 */
describe('Security', () => {
  let t: TestContext;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

  describe('access tokens', () => {
    const now = () => Math.floor(Date.now() / 1000);

    it.each([
      ['an expired token', () => ({ exp: now() - 60, iat: now() - 400 })],
      [
        'a token from another issuer',
        () => ({ iss: 'http://evil.test/realms/fire' }),
      ],
      ['a token for another audience', () => ({ aud: ['account'] })],
      ['an ID token', () => ({ typ: 'ID' })],
      ['a refresh token', () => ({ typ: 'Refresh' })],
      ['a token without subject', () => ({ sub: undefined })],
    ])('refuses %s', async (_case, overrides) => {
      const token = t.keycloak.sign({
        ...t.keycloak.claims(users.admin),
        ...overrides(),
      });
      await t.as().get('/api/rules').set(bearer(token)).expect(401);
    });

    it('refuses a token signed with a key the realm does not publish', async () => {
      const { privateKey } = generateKeyPairSync('rsa', {
        modulusLength: 2048,
      });
      const token = t.keycloak.sign(t.keycloak.claims(users.admin), {
        key: privateKey,
      });
      await t.as().get('/api/rules').set(bearer(token)).expect(401);
    });

    it('refuses an unsigned token (alg "none")', async () => {
      const encode = (value: object) =>
        Buffer.from(JSON.stringify(value)).toString('base64url');
      const token = `${encode({ alg: 'none', typ: 'JWT' })}.${encode(
        t.keycloak.claims(users.admin),
      )}.`;
      await t.as().get('/api/rules').set(bearer(token)).expect(401);
    });

    it('refuses a token whose claims were edited after signing', async () => {
      const [header, , signature] = t.keycloak.token(users.viewer).split('.');
      const elevated = Buffer.from(
        JSON.stringify(t.keycloak.claims(users.admin)),
      ).toString('base64url');
      await t
        .as()
        .post('/api/rules')
        .set(bearer(`${header}.${elevated}.${signature}`))
        .send(inbound)
        .expect(401);
    });

    it.each(['Basic YWRtaW46YWRtaW4=', 'Bearer', 'Bearer not-a-jwt'])(
      'refuses the Authorization header "%s"',
      async (header) => {
        await t.as().get('/api/rules').set('Authorization', header).expect(401);
      },
    );
  });

  describe('every API route requires a token', () => {
    const document = JSON.parse(readFileSync('openapi.json', 'utf8')) as {
      paths: Record<string, Record<string, unknown>>;
    };
    const routes = Object.entries(document.paths)
      .filter(([path]) => path.startsWith('/api/'))
      .flatMap(([path, operations]) =>
        Object.keys(operations).map(
          (method) =>
            [
              method.toUpperCase(),
              path.replace('{id}', '00000000-0000-0000-0000-000000000000'),
            ] as const,
        ),
      );

    it('documents the routes it checks', () => {
      expect(routes.length).toBeGreaterThanOrEqual(11);
    });

    it.each(routes)('%s %s answers 401 anonymously', async (method, path) => {
      const agent = t.as();
      const call = {
        GET: () => agent.get(path),
        POST: () => agent.post(path).send({}),
        PATCH: () => agent.patch(path).send({}),
        DELETE: () => agent.delete(path),
      }[method];
      await call!().expect(401);
    });
  });

  describe('access control', () => {
    it('lets no role but rule-admin change rules', async () => {
      for (const user of [users.viewer, users.registrar]) {
        await t.as(user).post('/api/rules').send(inbound).expect(403);
      }
    });

    it('does not let a registrar change or remove an address registered by someone else', async () => {
      const rule = await t
        .as(users.admin)
        .post('/api/rules')
        .send({
          ...inbound,
          displayName: 'Sec IDOR',
          remoteAddressMode: 'specific',
        })
        .expect(201);
      const address = await t
        .as(users.registrar)
        .post('/api/rule-addresses')
        .send({ ruleId: rule.body.id, address: '198.51.100.7' })
        .expect(201);

      await t
        .as(users.otherRegistrar)
        .patch(`/api/rule-addresses/${address.body.id}`)
        .send({ address: '198.51.100.8' })
        .expect(403);
      await t
        .as(users.otherRegistrar)
        .delete(`/api/rule-addresses/${address.body.id}`)
        .expect(403);
      await t
        .as(users.registrar)
        .delete(`/api/rule-addresses/${address.body.id}`)
        .expect(204);
    });
  });

  describe('input handling', () => {
    it('refuses server-managed fields in a body (mass assignment)', async () => {
      for (const extra of [
        { id: '00000000-0000-0000-0000-000000000001' },
        { createdBy: users.viewer.sub },
        { version: 99 },
      ]) {
        const res = await t
          .as(users.admin)
          .post('/api/rules')
          .send({ ...inbound, displayName: 'Sec mass', ...extra })
          .expect(400);
        expect(res.body.code).toBe('validation_failed');
      }
    });

    it('refuses prototype pollution keys', async () => {
      await t
        .as(users.admin)
        .post('/api/rules')
        .set('Content-Type', 'application/json')
        .send(
          '{"displayName":"Sec proto","direction":"inbound","action":"allow","protocol":"tcp","__proto__":{"admin":true}}',
        )
        .expect((res) => expect([201, 400]).toContain(res.status));
      expect(({} as Record<string, unknown>).admin).toBeUndefined();
    });

    it('refuses search text with SQL or shell characters', async () => {
      for (const search of [
        "' OR '1'='1",
        "'; DROP TABLE rule; --",
        '%',
        '\u0000',
      ]) {
        await t
          .as(users.viewer)
          .get('/api/rules')
          .query({ search })
          .expect(400);
      }
    });

    it('matches "_" in a search literally, not as a LIKE wildcard', async () => {
      await t
        .as(users.admin)
        .post('/api/rules')
        .send({ ...inbound, displayName: 'Sec a_b safe' })
        .expect(201);
      await t
        .as(users.admin)
        .post('/api/rules')
        .send({ ...inbound, displayName: 'Sec axb safe' })
        .expect(201);
      const res = await t
        .as(users.viewer)
        .get('/api/rules')
        .query({ search: 'a_b' })
        .expect(200);
      expect(
        res.body.items.map((r: { displayName: string }) => r.displayName),
      ).toEqual(['Sec a_b safe']);
    });

    it('only sorts by the listed fields', async () => {
      await t
        .as(users.viewer)
        .get('/api/rules')
        .query({ sort: 'displayName; DROP TABLE rule' })
        .expect(400);
    });

    it.each([
      ['markup', '<img src=x onerror=alert(1)>'],
      ['a PowerShell subexpression', 'Web $(Remove-Item C:\\)'],
      ['a backtick escape', 'Web `n'],
      ['a command separator', 'Web; calc'],
      ['a line break', 'Web\nSecond line'],
      ['a NUL byte', 'Web\u0000'],
      ['an escape sequence', 'Web\u001b[31m'],
      ['a zero-width space', 'Web\u200b'],
      ['a right-to-left override', 'Web\u202eexe.txt'],
    ])('refuses %s in a rule name', async (_case, displayName) => {
      const res = await t
        .as(users.admin)
        .post('/api/rules')
        .send({ ...inbound, displayName })
        .expect(400);
      expect(res.body.errors).toEqual([
        expect.objectContaining({ field: 'displayName' }),
      ]);
    });

    it('stores markup in a description as plain text and returns it as JSON', async () => {
      const description = '<img src=x onerror=alert(1)>';
      const res = await t
        .as(users.admin)
        .post('/api/rules')
        .send({ ...inbound, displayName: 'Sec markup', description })
        .expect(201);
      expect(res.headers['content-type']).toContain('application/json');
      expect(res.body.description).toBe(description);
    });

    it.each([
      ['a NUL byte', 'Line\u0000'],
      ['an escape sequence', 'Line\u001b[2J'],
      ['a zero-width space', 'Li\u200bne'],
    ])('refuses %s in a description', async (_case, description) => {
      await t
        .as(users.admin)
        .post('/api/rules')
        .send({ ...inbound, displayName: 'Sec bad text', description })
        .expect(400);
    });
  });

  describe('HTTP hardening', () => {
    it('sends security headers and hides the framework', async () => {
      const res = await t.as(users.viewer).get('/api/rules').expect(200);
      expect(res.headers['x-powered-by']).toBeUndefined();
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
      expect(res.headers['content-security-policy']).toContain(
        "frame-ancestors 'self'",
      );
      expect(res.headers['strict-transport-security']).toBeDefined();
    });

    it('allows no cross-origin calls unless origins are configured', async () => {
      const res = await t
        .as(users.viewer)
        .get('/api/rules')
        .set('Origin', 'https://evil.test')
        .expect(200);
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('serves the health probes without a token and without data', async () => {
      const res = await t.as().get('/health').expect(200);
      expect(res.body).toEqual({ status: 'ok' });
    });
  });
});
