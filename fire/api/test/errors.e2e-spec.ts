import { createTestApp, users, type TestContext } from './support/test-app.js';

const PROBLEM = 'application/problem+json';
const UUID_ZERO = '00000000-0000-0000-0000-000000000000';

/** Every error is Problem Details (RFC 9457) with a stable code and request id. */
describe('Error responses (Problem Details)', () => {
  let t: TestContext;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  it('answers 401 with a problem and a request id', async () => {
    const res = await t.as().get('/api/rules?page=2').expect(401);
    expect(res.headers['content-type']).toContain(PROBLEM);
    expect(res.headers['x-request-id']).toBeTruthy();
    expect(res.body).toEqual({
      type: 'about:blank',
      title: 'Unauthorized',
      status: 401,
      detail: expect.any(String),
      instance: '/api/rules',
      code: 'unauthorized',
      requestId: res.headers['x-request-id'],
    });
  });

  it('keeps a well-formed incoming X-Request-Id and replaces a malformed one', async () => {
    const kept = await t
      .as(users.viewer)
      .get('/api/rules')
      .set('X-Request-Id', 'trace-123')
      .expect(200);
    expect(kept.headers['x-request-id']).toBe('trace-123');

    const replaced = await t
      .as(users.viewer)
      .get('/api/rules')
      .set('X-Request-Id', 'bad id <script>')
      .expect(200);
    expect(replaced.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('lists each invalid body field', async () => {
    const res = await t
      .as(users.admin)
      .post('/api/rules')
      .send({ displayName: '', direction: 'sideways', localPorts: ['x'] })
      .expect(400);
    expect(res.headers['content-type']).toContain(PROBLEM);
    expect(res.body.code).toBe('validation_failed');
    expect(res.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ location: 'body', field: 'displayName' }),
        expect.objectContaining({ location: 'body', field: 'direction' }),
        expect.objectContaining({ location: 'body', field: 'action' }),
        expect.objectContaining({ location: 'body', field: 'localPorts.0' }),
      ]),
    );
  });

  it('tells where a query or path value failed', async () => {
    const query = await t
      .as(users.viewer)
      .get('/api/rules?sort=password&limit=1000')
      .expect(400);
    expect(query.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ location: 'query', field: 'sort' }),
        expect.objectContaining({ location: 'query', field: 'limit' }),
      ]),
    );

    const path = await t.as(users.viewer).get('/api/rules/123').expect(400);
    expect(path.body.errors).toEqual([
      expect.objectContaining({ location: 'path', field: '' }),
    ]);
  });

  it('answers malformed JSON without echoing parser details', async () => {
    const res = await t
      .as(users.admin)
      .post('/api/rules')
      .set('Content-Type', 'application/json')
      .send('{"displayName": ')
      .expect(400);
    expect(res.body).toMatchObject({
      code: 'bad_request',
      detail: 'The request body is not valid JSON',
    });
  });

  it('answers 413 for a body over the limit', async () => {
    const res = await t
      .as(users.admin)
      .post('/api/rules')
      .send({ displayName: 'x', description: 'a'.repeat(200_000) })
      .expect(413);
    expect(res.body.code).toBe('payload_too_large');
  });

  it('gives stable codes to domain errors', async () => {
    const missing = await t
      .as(users.viewer)
      .get(`/api/rules/${UUID_ZERO}`)
      .expect(404);
    expect(missing.body).toMatchObject({
      code: 'not_found',
      detail: 'Rule not found',
    });

    const unknownRule = await t
      .as(users.admin)
      .post('/api/rule-addresses')
      .send({ ruleId: UUID_ZERO, address: '203.0.113.1' })
      .expect(422);
    expect(unknownRule.body.code).toBe('rule_not_found');

    const body = {
      displayName: 'Errors e2e',
      direction: 'inbound',
      action: 'allow',
      protocol: 'tcp',
    };
    const created = await t
      .as(users.admin)
      .post('/api/rules')
      .send(body)
      .expect(201);
    const duplicate = await t
      .as(users.admin)
      .post('/api/rules')
      .send(body)
      .expect(409);
    expect(duplicate.body.code).toBe('duplicate');

    const anyScope = await t
      .as(users.admin)
      .post('/api/rule-addresses')
      .send({ ruleId: created.body.id, address: '203.0.113.1' })
      .expect(422);
    expect(anyScope.body.code).toBe('address_scope_any');

    const stale = await t
      .as(users.admin)
      .patch(`/api/rules/${created.body.id}`)
      .set('If-Match', '"7"')
      .send({ enabled: false })
      .expect(412);
    expect(stale.body.code).toBe('version_mismatch');
  });

  it('answers unknown routes with a problem', async () => {
    const res = await t.as(users.viewer).get('/api/nope').expect(404);
    expect(res.body).toMatchObject({
      code: 'not_found',
      instance: '/api/nope',
    });
  });
});
