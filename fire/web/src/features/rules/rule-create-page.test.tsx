import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { aRule, problem, users } from '../../test/fixtures';
import { renderApp } from '../../test/render';
import { API, server } from '../../test/server';

describe('New rule page', () => {
  it('checks required fields before calling the API', async () => {
    const create = vi.fn<() => Response>();
    server.use(http.post(`${API}/api/rules`, create));
    const { user } = await renderApp('/rules/new', users.admin);
    await user.click(
      await screen.findByRole('button', { name: 'Create rule' }),
    );
    expect(await screen.findByText('Name is required')).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
  });

  it("shows the API's field errors on the fields and opens their tab", async () => {
    server.use(
      http.post(`${API}/api/rules`, () =>
        HttpResponse.json(
          problem(400, 'validation_failed', 'Invalid', {
            errors: [
              {
                location: 'body',
                field: 'localPorts.0',
                message: 'Invalid port "99999"',
              },
            ],
          }),
          { status: 400 },
        ),
      ),
    );
    const { user } = await renderApp('/rules/new', users.admin);
    await user.type(
      await screen.findByRole('textbox', { name: 'Name' }),
      'Web',
    );
    await user.click(screen.getByRole('button', { name: 'Create rule' }));
    expect(
      await screen.findByText('Please check the form'),
    ).toBeInTheDocument();
    // The tab of the error opens by itself.
    expect(
      screen.getByRole('tab', { name: 'Protocols and Ports' }),
    ).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText('Invalid port "99999"')).toBeVisible();
  });

  it('checks ports before calling the API and opens the tab of the first error', async () => {
    const create = vi.fn<() => Response>();
    server.use(http.post(`${API}/api/rules`, create));
    const { user } = await renderApp('/rules/new', users.admin);
    await user.click(
      await screen.findByRole('tab', { name: 'Protocols and Ports' }),
    );
    const protocol = screen.getByRole('combobox', { name: 'Protocol type' });
    await user.clear(protocol);
    await user.type(protocol, 'tcp');
    await user.type(
      screen.getByRole('combobox', { name: 'Local ports' }),
      '99999{enter}',
    );
    await user.click(screen.getByRole('button', { name: 'Create rule' }));

    // The open tab has an error: it stays open.
    expect(
      await screen.findByText(
        'Invalid port "99999": expected 1-65535 or a range a-b',
      ),
    ).toBeVisible();
    expect(
      screen.getByRole('tab', { name: 'Protocols and Ports' }),
    ).toHaveAttribute('aria-selected', 'true');
    expect(create).not.toHaveBeenCalled();

    // Fixing it does not move; the next submit opens the name's tab.
    await user.click(screen.getByRole('combobox', { name: 'Local ports' }));
    await user.keyboard('{Backspace}');
    expect(screen.queryByText(/Invalid port "99999"/)).not.toBeInTheDocument();
    expect(
      screen.getByRole('tab', { name: 'Protocols and Ports' }),
    ).toHaveAttribute('aria-selected', 'true');
    await user.click(screen.getByRole('button', { name: 'Create rule' }));
    expect(screen.getByRole('tab', { name: 'General' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(await screen.findByText('Name is required')).toBeVisible();
  });

  it('reports a duplicate name', async () => {
    server.use(
      http.post(`${API}/api/rules`, () =>
        HttpResponse.json(problem(409, 'duplicate', 'Rule already exists'), {
          status: 409,
        }),
      ),
    );
    const { user } = await renderApp('/rules/new', users.admin);
    await user.type(
      await screen.findByRole('textbox', { name: 'Name' }),
      'Web',
    );
    await user.click(screen.getByRole('button', { name: 'Create rule' }));
    expect(await screen.findByText(/Rule already exists/)).toBeInTheDocument();
  });

  it('creates the rule and opens it', async () => {
    let body: unknown;
    server.use(
      http.post(`${API}/api/rules`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(aRule({ displayName: 'Web' }), {
          status: 201,
        });
      }),
      http.get(`${API}/api/rules/:id`, () =>
        HttpResponse.json(aRule({ displayName: 'Web' })),
      ),
      http.get(`${API}/api/rule-addresses`, () =>
        HttpResponse.json({ items: [], page: 1, limit: 100, total: 0 }),
      ),
    );
    const { user, router } = await renderApp('/rules/new', users.admin);
    await user.type(
      await screen.findByRole('textbox', { name: 'Name' }),
      'Web',
    );
    await user.click(screen.getByRole('button', { name: 'Create rule' }));
    expect(
      await screen.findByRole('heading', { name: 'Web', level: 2 }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/rules/${aRule().id}`);
    expect(body).toMatchObject({
      displayName: 'Web',
      description: null,
      direction: 'inbound',
    });
  });
});
