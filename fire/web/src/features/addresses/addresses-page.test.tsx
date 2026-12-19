import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { aRule, anAddress, page, users } from '../../test/fixtures';
import { renderApp } from '../../test/render';
import { API, server } from '../../test/server';

describe('IP addresses page', () => {
  it('searches by address and filters by rule through the URL', async () => {
    const rule = aRule({ displayName: 'Web server' });
    const queries: URLSearchParams[] = [];
    server.use(
      http.get(`${API}/api/rule-addresses`, ({ request }) => {
        queries.push(new URL(request.url).searchParams);
        return HttpResponse.json(page([anAddress()]));
      }),
      http.get(`${API}/api/rules`, () => HttpResponse.json(page([rule]))),
      http.get(`${API}/api/rules/:id`, () => HttpResponse.json(rule)),
    );
    const { user, router } = await renderApp('/addresses', users.viewer);
    expect(await screen.findByText('203.0.113.10')).toBeInTheDocument();

    await user.type(
      screen.getByRole('textbox', { name: 'Search addresses' }),
      '203.0',
    );
    await vi.waitFor(() =>
      expect(router.state.location.search).toMatchObject({ search: '203.0' }),
    );
    await vi.waitFor(() => expect(queries.at(-1)?.get('search')).toBe('203.0'));

    // Mantine keeps the dropdown hidden in jsdom: pick with the keyboard.
    await user.type(screen.getByRole('combobox', { name: 'Rule' }), 'Web');
    await vi.waitFor(() =>
      expect(
        document.querySelector('[role="option"][value="' + rule.id + '"]'),
      ).not.toBeNull(),
    );
    await user.keyboard('{ArrowDown}{Enter}');
    await vi.waitFor(() => expect(queries.at(-1)?.get('ruleId')).toBe(rule.id));
    expect(await screen.findByText('Rule: Web server')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear rule filter' }));
    // The unfiltered list is still fresh in the cache: no new request.
    await vi.waitFor(() =>
      expect(router.state.location.search).not.toHaveProperty('ruleId'),
    );
    expect(screen.getByRole('combobox', { name: 'Rule' })).toHaveValue('');
  });

  it('flags a search the API would refuse and does not send it', async () => {
    const queries: URLSearchParams[] = [];
    server.use(
      http.get(`${API}/api/rule-addresses`, ({ request }) => {
        queries.push(new URL(request.url).searchParams);
        return HttpResponse.json(page([anAddress()]));
      }),
    );
    const { user, router } = await renderApp('/addresses', users.viewer);
    expect(await screen.findByText('203.0.113.10')).toBeInTheDocument();
    const sent = queries.length;

    await user.type(
      screen.getByRole('textbox', { name: 'Search addresses' }),
      "10' OR 1=1",
    );
    expect(
      await screen.findByText(
        'Use only digits, a-f (IPv6), ".", ":", "/" and "-"',
      ),
    ).toBeVisible();
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(queries).toHaveLength(sent);
    expect(router.state.location.search).not.toHaveProperty('search');
    // The list keeps its results.
    expect(screen.getByText('203.0.113.10')).toBeInTheDocument();
  });

  it('drops a search from a hand-edited URL that the API would refuse', async () => {
    const queries: URLSearchParams[] = [];
    server.use(
      http.get(`${API}/api/rule-addresses`, ({ request }) => {
        queries.push(new URL(request.url).searchParams);
        return HttpResponse.json(page([anAddress()]));
      }),
    );
    await renderApp(
      `/addresses?search=${encodeURIComponent("'; DROP TABLE x")}`,
      users.viewer,
    );
    expect(await screen.findByText('203.0.113.10')).toBeInTheDocument();
    expect(queries.at(-1)?.has('search')).toBe(false);
  });
});
