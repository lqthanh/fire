import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { aRule, anAddress, page, users } from '../../test/fixtures';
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

  it('adds an address and shows the API error on the field', async () => {
    mockRule();
    server.use(
      http.post(`${API}/api/rule-addresses`, () =>
        HttpResponse.json(
          {
            type: 'about:blank',
            title: 'Bad Request',
            status: 400,
            detail: 'Invalid',
            instance: '/api/rule-addresses',
            code: 'validation_failed',
            requestId: 'r',
            errors: [
              {
                location: 'body',
                field: 'address',
                message: 'Not an IP address',
              },
            ],
          },
          { status: 400 },
        ),
      ),
    );
    const { user } = await renderApp(`/rules/${rule.id}`, users.registrar);
    const remote = await screen.findByRole('region', {
      name: 'Remote IP addresses',
    });
    await user.click(within(remote).getByRole('button', { name: 'Add' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Address' }),
      '999.1.1.1',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));
    expect(
      await within(dialog).findByText('Not an IP address'),
    ).toBeInTheDocument();
  });
});
