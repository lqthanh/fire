import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { UserManager } from 'oidc-client-ts';
import type { AuthUser } from '../api/generated';
import { client } from '../api/generated/client.gen';
import { configureApiClient } from '../api/client';
import { createQueryClient } from '../api/query-client';
import { AppProviders } from '../app/providers';
import { createAppRouter } from '../app/router';
import { API, server } from './server';

export const signinRedirect = vi.fn(() => Promise.resolve());

/** A UserManager stand-in: a fixed token, and a spy for sign-in redirects. */
export const fakeUserManager = {
  getUser: () => Promise.resolve({ access_token: 'test-token' }),
  signinRedirect,
} as unknown as UserManager;

vi.mock('react-oidc-context', () => ({
  useAuth: () => ({
    isAuthenticated: true,
    user: { profile: { preferred_username: 'test' } },
    signoutRedirect: vi.fn(),
  }),
}));

/**
 * Renders the whole app (router, providers, real API client) at `url`,
 * signed in as `user`; the API is the MSW mock at `API`.
 */
export async function renderApp(url: string, user: AuthUser) {
  configureApiClient(API, fakeUserManager);
  client.setConfig({ fetch: (input, init) => fetch(input, init) });
  server.use(http.get(`${API}/api/auth/me`, () => HttpResponse.json(user)));
  const queryClient = createQueryClient();
  queryClient.setDefaultOptions({
    ...queryClient.getDefaultOptions(),
    queries: { ...queryClient.getDefaultOptions().queries, retry: false },
  });
  const router = createAppRouter(
    queryClient,
    createMemoryHistory({ initialEntries: [url] }),
  );
  await router.load();
  const view = render(
    <AppProviders queryClient={queryClient}>
      <RouterProvider router={router} />
    </AppProviders>,
  );
  return { ...view, router, queryClient, user: userEvent.setup() };
}
