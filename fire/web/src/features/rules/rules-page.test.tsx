import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { aRule, page, problem, users } from '../../test/fixtures';
import { renderApp } from '../../test/render';
import { API, server } from '../../test/server';

describe('Rules page', () => {
  it('lists rules with their badges', async () => {
    server.use(
      http.get(`${API}/api/rules`, () =>
        HttpResponse.json(
          page([
            aRule(),
            aRule({
              id: '33333333-3333-4333-8333-333333333333',
              displayName: 'DNS',
              action: 'block',
            }),
          ]),
        ),
      ),
    );
    await renderApp('/rules', users.viewer);
    expect(
      await screen.findByRole('link', { name: 'Web server' }),
    ).toBeInTheDocument();
    const dnsRow = screen.getByRole('link', { name: 'DNS' }).closest('tr')!;
    expect(within(dnsRow).getByText('Block')).toBeInTheDocument();
    expect(screen.getByText('1–2 of 2')).toBeInTheDocument();
  });

  it('sends the filters of the URL to the API', async () => {
    let query: URLSearchParams | undefined;
    server.use(
      http.get(`${API}/api/rules`, ({ request }) => {
        query = new URL(request.url).searchParams;
        return HttpResponse.json(page([]));
      }),
    );
    await renderApp(
      '/rules?direction=outbound&enabled=false&sort=displayName&page=1',
      users.viewer,
    );
    expect(await screen.findByText('No rules match.')).toBeInTheDocument();
    expect(Object.fromEntries(query!)).toMatchObject({
      direction: 'outbound',
      enabled: 'false',
      sort: 'displayName',
    });
  });

  it('hides write actions from users without rule-admin', async () => {
    server.use(
      http.get(`${API}/api/rules`, () => HttpResponse.json(page([aRule()]))),
    );
    await renderApp('/rules', users.viewer);
    await screen.findByRole('link', { name: 'Web server' });
    expect(
      screen.queryByRole('link', { name: 'New rule' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /^Delete/ }),
    ).not.toBeInTheDocument();
  });

  it('shows the actions to a rule admin', async () => {
    server.use(
      http.get(`${API}/api/rules`, () => HttpResponse.json(page([aRule()]))),
    );
    await renderApp('/rules', users.admin);
    expect(
      await screen.findByRole('link', { name: 'New rule' }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: 'Delete Web server' }),
    ).toBeInTheDocument();
  });

  it('shows an error with a retry button when the list fails, then recovers', async () => {
    let calls = 0;
    server.use(
      http.get(`${API}/api/rules`, () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json(problem(503, 'service_unavailable', 'Down'), {
              status: 503,
            })
          : HttpResponse.json(page([aRule()]));
      }),
    );
    const { user } = await renderApp('/rules', users.viewer);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/temporarily unavailable/);
    expect(alert).toHaveTextContent('req-test');
    await user.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByRole('link', { name: 'Web server' }),
    ).toBeInTheDocument();
  });

  it('deletes a rule after confirmation, sending its version', async () => {
    let ifMatch: string | null = null;
    server.use(
      http.get(`${API}/api/rules`, () =>
        HttpResponse.json(page([aRule({ version: 4 })])),
      ),
      http.delete(`${API}/api/rules/:id`, ({ request }) => {
        ifMatch = request.headers.get('If-Match');
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { user } = await renderApp('/rules', users.admin);
    await user.click(
      await screen.findByRole('button', { name: 'Delete Web server' }),
    );
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(ifMatch).toBe('"4"'));
    expect(await screen.findByText('Rule deleted')).toBeInTheDocument();
  });

  it('renders names as text, never as HTML', async () => {
    const displayName = '<img src=x onerror="window.__xss=1">';
    server.use(
      http.get(`${API}/api/rules`, () =>
        HttpResponse.json(page([aRule({ displayName })])),
      ),
    );
    const { container } = await renderApp('/rules', users.viewer);
    expect(
      await screen.findByRole('link', { name: displayName }),
    ).toBeInTheDocument();
    expect(container.querySelector('img[src="x"]')).toBeNull();
  });
});
