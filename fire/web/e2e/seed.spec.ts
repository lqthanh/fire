import { expect, test } from '@playwright/test';
import { signIn } from './support/session';
import { users } from './support/users';

/**
 * Seed of the Playwright test agents (.claude/agents/playwright-test-*):
 * the stack running and an admin signed in on the rules page. Generated
 * tests start from here.
 */
test.describe('Seed', () => {
  test('seed', async ({ page }) => {
    await signIn(page, users.admin);
    await expect(
      page.getByRole('heading', { name: 'Firewall rules' }),
    ).toBeVisible();
  });
});
