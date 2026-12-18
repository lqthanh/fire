import { expect, test } from '@playwright/test';
import { createRule } from './support/rules';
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
      JSON.stringify({ ...localStorage, ...sessionStorage }),
    );
    expect(storage).not.toContain(token);
    expect(storage).not.toContain('refresh_token');
    expect(page.url()).not.toContain('code=');
    expect(page.url()).not.toContain('state=');
  });

  test('renders user-supplied text as text (no stored XSS)', async ({
    page,
  }) => {
    const payload = `<img src=x onerror="window.__xss=1"> ${Date.now()}`;
    await signIn(page, users.admin);
    await createRule(page, { name: payload });
    await expect(
      page.getByRole('heading', { name: payload, level: 2 }),
    ).toBeVisible();
    await page.goto(`/rules?search=${encodeURIComponent(payload)}`);
    await expect(page.getByRole('link', { name: payload })).toBeVisible();
    expect(
      await page.evaluate(() => (window as { __xss?: number }).__xss),
    ).toBeUndefined();
    await expect(page.locator('img[src="x"]')).toHaveCount(0);
  });

  test('ignores script in the URL', async ({ page }) => {
    await signIn(page, users.viewer);
    await page.goto(
      '/rules?search=%3Cscript%3Ewindow.__xss%3D1%3C%2Fscript%3E',
    );
    await expect(
      page.getByRole('textbox', { name: 'Search by name' }),
    ).toHaveValue('<script>window.__xss=1</script>');
    expect(
      await page.evaluate(() => (window as { __xss?: number }).__xss),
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
});
