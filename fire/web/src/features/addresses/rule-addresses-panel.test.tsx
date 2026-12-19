import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { aRule, anAddress, page, problem, users } from '../../test/fixtures';
import { renderApp } from '../../test/render';
import { API, server } from '../../test/server';

const rule = aRule({ localAddressMode: 'any', remoteAddressMode: 'specific' });
const robs = anAddress({
  id: '44444444-4444-4444-8444-444444444444',
  address: '198.51.100.7',
  createdBy: {
    id: users.registrar.id,
    username: 'rob',
    displayName: 'Rob Registrar',
  },
});
const adas = anAddress();

function mockRule() {
  server.use(
    http.get(`${API}/api/rules/:id`, () => HttpResponse.json(rule)),
    http.get(`${API}/api/rule-addresses`, () =>
      HttpResponse.json(page([adas, robs])),
    ),
  );
}

describe('Rule scope panel', () => {
  it('shows "any" sides without addresses or an Add button', async () => {
    mockRule();
    await renderApp(`/rules/${rule.id}`, users.admin);
    const local = await screen.findByRole('region', {
      name: 'Local IP addresses',
    });
    expect(within(local).getByText('Any IP address')).toBeInTheDocument();
    expect(
      within(local).queryByRole('button', { name: 'Add' }),
    ).not.toBeInTheDocument();
  });

  it('lets a registrar change only the addresses they registered', async () => {
    mockRule();
    await renderApp(`/rules/${rule.id}`, users.registrar);
    const remote = await screen.findByRole('region', {
      name: 'Remote IP addresses',
    });
    expect(
      await within(remote).findByRole('button', { name: 'Edit 198.51.100.7' }),
    ).toBeInTheDocument();
    expect(
      within(remote).queryByRole('button', { name: 'Edit 203.0.113.10' }),
    ).not.toBeInTheDocument();
    expect(
      within(remote).getByRole('button', { name: 'Add' }),
    ).toBeInTheDocument();
  });

  it('gives a viewer no write buttons', async () => {
    mockRule();
    await renderApp(`/rules/${rule.id}`, users.viewer);
    const remote = await screen.findByRole('region', {
      name: 'Remote IP addresses',
    });
    await within(remote).findByText('198.51.100.7');
    expect(within(remote).queryAllByRole('button')).toHaveLength(0);
  });

  it('previews addresses and blocks invalid ones before any request', async () => {
    mockRule();
    const posted = vi.fn<() => void>();
    server.use(
      http.post(`${API}/api/rule-addresses`, () => {
        posted();
        return HttpResponse.json(anAddress(), { status: 201 });
      }),
    );
    const { user } = await renderApp(`/rules/${rule.id}`, users.registrar);
    const remote = await screen.findByRole('region', {
      name: 'Remote IP addresses',
    });
    await user.click(within(remote).getByRole('button', { name: 'Add' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Addresses' }),
      '10.0.0.7/24{enter}999.1.1.1',
    );
    const preview = within(dialog).getByRole('region', {
      name: 'Address preview',
    });
    expect(within(preview).getByText('10.0.0.0/24')).toBeInTheDocument();
    expect(within(preview).getByText('Subnet')).toBeInTheDocument();
    expect(
      within(preview).getByText(/Invalid address "999.1.1.1"/),
    ).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole('button', { name: 'Add 2 addresses' }),
    );
    expect(
      await within(dialog).findByText('Fix the invalid address below'),
    ).toBeInTheDocument();
    expect(posted).not.toHaveBeenCalled();
  });

  it('adds several addresses and keeps the ones the API refused', async () => {
    mockRule();
    const sent: unknown[] = [];
    server.use(
      http.post(`${API}/api/rule-addresses`, async ({ request }) => {
        const body = (await request.json()) as { address: string };
        sent.push(body);
        return body.address === '203.0.113.10'
          ? HttpResponse.json(
              problem(409, 'duplicate', 'Rule address already exists'),
              { status: 409 },
            )
          : HttpResponse.json(anAddress({ address: body.address }), {
              status: 201,
            });
      }),
    );
    const { user } = await renderApp(`/rules/${rule.id}`, users.registrar);
    const remote = await screen.findByRole('region', {
      name: 'Remote IP addresses',
    });
    await user.click(within(remote).getByRole('button', { name: 'Add' }));
    const dialog = await screen.findByRole('dialog');
    const textbox = within(dialog).getByRole('textbox', { name: 'Addresses' });
    await user.type(textbox, '198.51.100.1, 203.0.113.10/32, 2001:DB8::1');
    await user.click(
      within(dialog).getByRole('button', { name: 'Add 3 addresses' }),
    );

    expect(await within(dialog).findByText('Not added')).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Rule address already exists/),
    ).toBeInTheDocument();
    expect(textbox).toHaveValue('203.0.113.10');
    // What is left can be fixed with the live preview.
    await user.clear(textbox);
    await user.type(textbox, '300.1.1.1');
    expect(
      within(dialog).getByText(/Invalid address "300.1.1.1"/),
    ).toBeInTheDocument();
    expect(sent).toEqual([
      { ruleId: rule.id, side: 'remote', address: '198.51.100.1' },
      { ruleId: rule.id, side: 'remote', address: '203.0.113.10' },
      { ruleId: rule.id, side: 'remote', address: '2001:db8::1' },
    ]);
    expect(
      await screen.findByText('2 of 3 addresses added'),
    ).toBeInTheDocument();
  });

  it('stops at an error about the rule and sends nothing more', async () => {
    mockRule();
    const posted = vi.fn<() => void>();
    server.use(
      http.post(`${API}/api/rule-addresses`, () => {
        posted();
        return HttpResponse.json(
          problem(422, 'address_scope_any', 'The rule scope is "any"'),
          { status: 422 },
        );
      }),
    );
    const { user } = await renderApp(`/rules/${rule.id}`, users.registrar);
    const remote = await screen.findByRole('region', {
      name: 'Remote IP addresses',
    });
    await user.click(within(remote).getByRole('button', { name: 'Add' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Addresses' }),
      '198.51.100.1, 198.51.100.2',
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Add 2 addresses' }),
    );
    expect(
      await within(dialog).findByText(/The rule scope is "any"/),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/Not sent/)).toBeInTheDocument();
    expect(posted).toHaveBeenCalledTimes(1);
  });

  it('edits one address with the If-Match header and only the changed field', async () => {
    mockRule();
    let patch: { body: unknown; ifMatch: string | null } | undefined;
    server.use(
      http.patch(`${API}/api/rule-addresses/:id`, async ({ request }) => {
        patch = {
          body: await request.json(),
          ifMatch: request.headers.get('If-Match'),
        };
        return HttpResponse.json(robs);
      }),
    );
    const { user } = await renderApp(`/rules/${rule.id}`, users.registrar);
    await user.click(
      await screen.findByRole('button', { name: 'Edit 198.51.100.7' }),
    );
    const dialog = await screen.findByRole('dialog');
    const textbox = within(dialog).getByRole('textbox', { name: 'Address' });
    await user.clear(textbox);
    await user.type(textbox, '198.51.100.8/32');
    expect(
      within(dialog).getByText('from 198.51.100.8/32'),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await vi.waitFor(() =>
      expect(patch).toEqual({
        body: { address: '198.51.100.8' },
        ifMatch: '"1"',
      }),
    );
  });
  it('keeps the dialog open until every address is sent', async () => {
    mockRule();
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    server.use(
      http.post(`${API}/api/rule-addresses`, async () => {
        await gate;
        return HttpResponse.json(anAddress(), { status: 201 });
      }),
    );
    const { user } = await renderApp(`/rules/${rule.id}`, users.registrar);
    const remote = await screen.findByRole('region', {
      name: 'Remote IP addresses',
    });
    await user.click(within(remote).getByRole('button', { name: 'Add' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Addresses' }),
      '198.51.100.1',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));
    await vi.waitFor(() =>
      expect(
        within(dialog).getByRole('button', { name: 'Cancel' }),
      ).toBeDisabled(),
    );
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    release();
    expect(await screen.findByText('Address added')).toBeInTheDocument();
    await vi.waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
  });
});
