import { expect, type Page } from '@playwright/test';
import type { TestUser } from './users';

/** Opens `path` and signs in on the fake Keycloak page as `user`. */
export async function signIn(page: Page, user: TestUser, path = '/rules') {
  await page.goto(path);
  await page
    .getByRole('button', { name: new RegExp(`^Sign in as ${user.username} `) })
    .click();
  await expect(page.getByRole('button', { name: 'Account' })).toBeVisible();
}
