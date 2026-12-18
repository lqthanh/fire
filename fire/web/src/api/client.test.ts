import { http, HttpResponse } from 'msw';
import { listRules } from './generated';
import { safeReturnPath } from './client';
import { ApiError } from './api-error';
import { fakeUserManager, signinRedirect } from '../test/render';
import { API, server } from '../test/server';
import { page, problem } from '../test/fixtures';
import { configureApiClient } from './client';
import { client } from './generated/client.gen';

beforeEach(() => {
  signinRedirect.mockClear();
  configureApiClient(API, fakeUserManager);
  client.setConfig({ fetch: (input, init) => fetch(input, init) });
});

describe('configured API client', () => {
  it('sends the access token', async () => {
    let authorization: string | null = null;
    server.use(
      http.get(`${API}/api/rules`, ({ request }) => {
        authorization = request.headers.get('Authorization');
        return HttpResponse.json(page([]));
      }),
    );
    await listRules();
    expect(authorization).toBe('Bearer test-token');
  });

  it('rejects with an ApiError carrying the problem', async () => {
    server.use(
      http.get(`${API}/api/rules`, () =>
        HttpResponse.json(problem(403, 'forbidden', 'Forbidden'), {
          status: 403,
          headers: { 'Content-Type': 'application/problem+json' },
        }),
      ),
    );
    const error: unknown = await listRules().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 403, code: 'forbidden' });
  });

  it('rejects with a network error when the server cannot be reached', async () => {
    server.use(http.get(`${API}/api/rules`, () => HttpResponse.error()));
    await expect(listRules()).rejects.toMatchObject({
      code: 'network_error',
      status: 0,
    });
  });

  it('signs in again on 401, at most once per 30 seconds', async () => {
    server.use(
      http.get(`${API}/api/rules`, () =>
        HttpResponse.json(problem(401, 'unauthorized', 'Unauthorized'), {
          status: 401,
        }),
      ),
    );
    await expect(listRules()).rejects.toMatchObject({ status: 401 });
    await expect(listRules()).rejects.toMatchObject({ status: 401 });
    expect(signinRedirect).toHaveBeenCalledTimes(1);
  });
});

describe('safeReturnPath (open redirect protection)', () => {
  it.each([
    ['/rules?page=2#top', '/rules?page=2#top'],
    ['/addresses', '/addresses'],
    ['//evil.test/x', '/'],
    ['/\\evil.test', '/'],
    ['https://evil.test', '/'],
    ['javascript:alert(1)', '/'],
    [undefined, '/'],
    [42, '/'],
  ])('%s -> %s', (input, expected) => {
    expect(safeReturnPath(input)).toBe(expected);
  });
});
