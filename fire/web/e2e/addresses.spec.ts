import { expect, test } from '@playwright/test';
import { createRule, unique } from './support/rules';
import { signIn } from './support/session';
import { users } from './support/users';

test.describe('IP addresses', () => {
  let ruleId: string;
  let ruleName: string;

  test.beforeEach(async ({ page }) => {
    await signIn(page, users.admin);
    ruleName = unique('RDP');
    ruleId = await createRule(page, {
      name: ruleName,
      protocol: 'tcp',
      localPorts: ['3389'],
      remoteSpecific: true,
    });
    await page.context().clearCookies();
  });

  test('a registrar adds, edits and removes their address on a rule', async ({
    page,
  }) => {
    await signIn(page, users.registrar, `/rules/${ruleId}`);
    const remote = page.getByRole('region', { name: 'Remote IP addresses' });
    await expect(remote.getByText('No addresses yet')).toBeVisible();

    await remote.getByRole('button', { name: 'Add' }).click();
    const dialog = page.getByRole('dialog');
    await dialog
      .getByRole('textbox', { name: 'Address' })
      .fill('10.20.0.0/255.255.0.0');
    await dialog.getByRole('button', { name: 'Add' }).click();
    // Stored in canonical form, with its kind.
    await expect(remote.getByText('10.20.0.0/16')).toBeVisible();
    await expect(remote.getByText('Subnet')).toBeVisible();

    await remote.getByRole('button', { name: 'Edit 10.20.0.0/16' }).click();
    await dialog
      .getByRole('textbox', { name: 'Address' })
      .fill('10.20.0.1-10.20.0.9');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(remote.getByText('10.20.0.1-10.20.0.9')).toBeVisible();
    await expect(remote.getByText('Range')).toBeVisible();

    await remote
      .getByRole('button', { name: 'Remove 10.20.0.1-10.20.0.9' })
      .click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Remove' })
      .click();
    await expect(remote.getByText('No addresses yet')).toBeVisible();
  });

  test('an invalid address is shown on the field', async ({ page }) => {
    await signIn(page, users.registrar, `/rules/${ruleId}`);
    await page
      .getByRole('region', { name: 'Remote IP addresses' })
      .getByRole('button', { name: 'Add' })
      .click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox', { name: 'Address' }).fill('300.1.1.1');
    await dialog.getByRole('button', { name: 'Add' }).click();
    await expect(dialog.locator('.mantine-InputWrapper-error')).toBeVisible();
    await expect(dialog).toBeVisible();
  });

  test("another registrar cannot change someone else's address", async ({
    page,
  }) => {
    await signIn(page, users.registrar, `/rules/${ruleId}`);
    const remote = page.getByRole('region', { name: 'Remote IP addresses' });
    await remote.getByRole('button', { name: 'Add' }).click();
    await page
      .getByRole('dialog')
      .getByRole('textbox', { name: 'Address' })
      .fill('198.51.100.20');
    await page.getByRole('dialog').getByRole('button', { name: 'Add' }).click();
    await expect(remote.getByText('198.51.100.20')).toBeVisible();

    await page.context().clearCookies();
    await signIn(page, users.otherRegistrar, `/rules/${ruleId}`);
    await expect(remote.getByText('198.51.100.20')).toBeVisible();
    await expect(
      remote.getByRole('button', { name: 'Edit 198.51.100.20' }),
    ).toHaveCount(0);
    await expect(
      remote.getByRole('button', { name: 'Remove 198.51.100.20' }),
    ).toHaveCount(0);
  });

  test('a registrar registers an address from the IP addresses page and filters "only mine"', async ({
    page,
  }) => {
    await signIn(page, users.registrar, '/addresses');
    await page.getByRole('button', { name: 'Add IP address' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('combobox', { name: 'Rule' }).fill(ruleName);
    await page.getByRole('option', { name: ruleName }).click();
    await dialog.getByRole('textbox', { name: 'Address' }).fill('DNS');
    await dialog.getByRole('button', { name: 'Add' }).click();
    await expect(page.getByText('Address added')).toBeVisible();

    await page.getByRole('switch', { name: 'Only mine' }).check();
    await expect(page).toHaveURL(/mine=true/);
    const row = page.getByRole('row').filter({ hasText: ruleName });
    await expect(row).toContainText('DNS');
    await expect(row).toContainText('Keyword');
    await expect(row).toContainText('Rob Registrar');
  });
});
