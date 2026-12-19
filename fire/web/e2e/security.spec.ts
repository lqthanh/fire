import { expect, test } from '@playwright/test';
import { createRule, unique } from './support/rules';
import { signIn } from './support/session';
import { users } from './support/users';

test.describe('Security', () => {
  test('every page requires sign-in', async ({ page }) => {
    for (const path of ['/rules', '/rules/new', '/addresses']) {
      await page.goto(path);
      await expect(
        page.getByRole('heading', { name: 'Sign in to fire (test)' }),
      ).toBeVisible();
    }
  });

  test('returns to the page asked for after sign-in', async ({ page }) => {
    await signIn(page, users.viewer, '/addresses?side=local');
    await expect(page).toHaveURL(/\/addresses\?side=local$/);
    await expect(
      page.getByRole('heading', { name: 'IP addresses' }),
    ).toBeVisible();
  });

  test('keeps tokens out of web storage and out of the URL', async ({
    page,
  }) => {
    let token = '';
    page.on('request', (request) => {
      const header = request.headers().authorization;
      if (header?.startsWith('Bearer ')) token = header.slice(7);
    });
    await signIn(page, users.admin);
    await expect.poll(() => token).not.toBe('');

    const storage = await page.evaluate(() =>
      [localStorage, sessionStorage]
        .flatMap((store) =>
          Object.keys(store).map((key) => `${key}=${store.getItem(key)}`),
        )
        .join('\n'),
    );
    expect(storage).not.toContain(token);
    expect(storage).not.toContain('refresh_token');
    expect(page.url()).not.toContain('code=');
    expect(page.url()).not.toContain('state=');
  });

  // The API side is covered by fire-api's security e2e tests.
  test('refuses markup in a rule name', async ({ page }) => {
    await signIn(page, users.admin, '/rules/new');
    await page
      .getByRole('textbox', { name: 'Name' })
      .fill('<img src=x onerror="window.xssFired=1">');
    await page.getByRole('button', { name: 'Create rule' }).click();
    await expect(page.getByText(/^Use only letters, digits/)).toBeVisible();
  });

  test('renders user-supplied text as text (no stored XSS)', async ({
    page,
  }) => {
    const payload = `<img src=x onerror="window.xssFired=1"> ${Date.now()}`;
    const name = unique('Markup');
    await signIn(page, users.admin, '/rules/new');
    await page.getByRole('textbox', { name: 'Name' }).fill(name);
    await page.getByRole('textbox', { name: 'Description' }).fill(payload);
    await page.getByRole('button', { name: 'Create rule' }).click();
    await expect(page.getByRole('heading', { name, level: 2 })).toBeVisible();
    await expect(page.getByText(payload)).toBeVisible();
    expect(
      await page.evaluate(() => (window as { xssFired?: number }).xssFired),
    ).toBeUndefined();
    await expect(page.locator('img[src="x"]')).toHaveCount(0);
  });

  test('drops script from the URL search', async ({ page }) => {
    await signIn(page, users.viewer);
    await page.goto(
      '/rules?search=%3Cscript%3Ewindow.xssFired%3D1%3C%2Fscript%3E',
    );
    await expect(
      page.getByRole('textbox', { name: 'Search by name' }),
    ).toHaveValue('');
    expect(
      await page.evaluate(() => (window as { xssFired?: number }).xssFired),
    ).toBeUndefined();
  });

  test('signs in again when the API rejects the session', async ({ page }) => {
    await signIn(page, users.viewer);
    await page.route('**/api/rules?*', (route) =>
      route.fulfill({
        status: 401,
        contentType: 'application/problem+json',
        body: JSON.stringify({
          type: 'about:blank',
          title: 'Unauthorized',
          status: 401,
          detail: 'Unauthorized',
          instance: '/api/rules',
          code: 'unauthorized',
          requestId: 'x',
        }),
      }),
    );
    await page.getByRole('link', { name: 'IP addresses' }).click();
    await page.getByRole('link', { name: 'Firewall rules' }).click();
    // Back from the (fake) Keycloak with its SSO session, on the same page.
    await page.unroute('**/api/rules?*');
    await expect(page).toHaveURL(/\/rules/);
    await expect(
      page.getByRole('heading', { name: 'Firewall rules' }),
    ).toBeVisible();
  });

  test('signing out ends the Keycloak session', async ({ page }) => {
    await signIn(page, users.viewer);
    await page.getByRole('button', { name: 'Account' }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(
      page.getByRole('heading', { name: 'Sign in to fire (test)' }),
    ).toBeVisible();
  });

  test('runs under the Content Security Policy without violations', async ({
    page,
  }) => {
    const violations: string[] = [];
    page.on('console', (message) => {
      if (/Content Security Policy/i.test(message.text()))
        violations.push(message.text());
    });
    await signIn(page, users.admin);
    await createRule(page, { name: `CSP ${Date.now()}`, remoteSpecific: true });
    await page.getByRole('link', { name: 'IP addresses' }).click();
    await expect(
      page.getByRole('heading', { name: 'IP addresses' }),
    ).toBeVisible();
    expect(violations).toEqual([]);
  });

  test('serves the app with security headers', async ({ request }) => {
    test.skip(
      !process.env.E2E_EXTERNAL_WEB,
      'Only the nginx of the Docker image sets them',
    );
    for (const path of ['/', '/rules/some/deep/link', '/config.js']) {
      const res = await request.get(path);
      expect(res.status()).toBe(200);
      const headers = res.headers();
      expect(headers['content-security-policy']).toContain(
        "frame-ancestors 'none'",
      );
      expect(headers['content-security-policy']).toContain("script-src 'self'");
      expect(headers['x-frame-options']).toBe('DENY');
      expect(headers['x-content-type-options']).toBe('nosniff');
      expect(headers['referrer-policy']).toBe('no-referrer');
      expect(headers.server ?? '').not.toMatch(/\d/);
    }
    expect((await request.get('/config.js')).headers()['cache-control']).toBe(
      'no-store',
    );
  });
});
