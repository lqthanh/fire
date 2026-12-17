import { DataSource } from 'typeorm';
import { createTestApp, users, type TestContext } from './support/test-app.js';

describe('User profiles', () => {
  let t: TestContext;
  let db: DataSource;

  beforeAll(async () => {
    t = await createTestApp();
    db = t.app.get(DataSource);
  });

  afterAll(async () => {
    await t.close();
  });

  const profile = async (id: string) =>
    (await db.query('SELECT * FROM user_profile WHERE id = $1', [id]))[0] as
      { username: string; display_name: string; email: string } | undefined;

  it('records the caller from the token on an authenticated request', async () => {
    expect(await profile(users.viewer.sub)).toBeUndefined();
    await t.as(users.viewer).get('/api/rules').expect(200);
    expect(await profile(users.viewer.sub)).toMatchObject({
      username: 'val',
      display_name: 'Val Viewer',
      email: 'val@example.com',
    });
  });

  it('records nothing for anonymous or rejected requests', async () => {
    const [{ count }] = await db.query(
      'SELECT count(*)::int AS count FROM user_profile',
    );
    await t.as().get('/api/rules').expect(401);
    await t.as().get('/health').expect(200);
    expect(
      (await db.query('SELECT count(*)::int AS count FROM user_profile'))[0]
        .count,
    ).toBe(count);
  });

  it('refreshes the name when the token changes', async () => {
    await t.as(users.viewer).get('/api/rules').expect(200);
    await t
      .as({ ...users.viewer, name: 'Valerie Viewer' })
      .get('/api/rules')
      .expect(200);
    expect((await profile(users.viewer.sub))?.display_name).toBe(
      'Valerie Viewer',
    );
  });
});
