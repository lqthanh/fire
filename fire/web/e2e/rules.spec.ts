import { expect, test } from '@playwright/test';
import { createRule, fillTags, unique } from './support/rules';
import { signIn } from './support/session';
import { users } from './support/users';

test.describe('Rules CRUD', () => {
  test('a rule admin creates a rule and sees it in the list', async ({
    page,
  }) => {
    await signIn(page, users.admin);
    const name = unique('Web');
    await createRule(page, {
      name,
      protocol: 'tcp',
      localPorts: ['443', '8080-8090'],
    });

    const ports = page.getByRole('region', { name: 'Protocols and Ports' });
    await expect(ports).toContainText('TCP');
    await expect(ports).toContainText('443, 8080-8090');

    await page.getByRole('link', { name: 'Firewall rules' }).first().click();
    await page.getByRole('textbox', { name: 'Search by name' }).fill(name);
    await expect(page).toHaveURL(/search=/);
    await expect(page.getByRole('link', { name })).toBeVisible();
    await expect(page.getByText('1–1 of 1')).toBeVisible();
  });

  test('an invalid port is caught in the form, on its tab', async ({
    page,
  }) => {
    await signIn(page, users.admin, '/rules/new');
    await page.getByRole('tab', { name: 'Protocols and Ports' }).click();
    await fillTags(page, 'Local ports', ['99999']);
    await page.getByRole('button', { name: 'Create rule' }).click();
    await expect(page.getByText(/Invalid port "99999"/)).toBeVisible();

    // Fixed: the next refusal opens the tab of the missing name.
    await page.getByRole('combobox', { name: 'Local ports' }).click();
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Create rule' }).click();
    await expect(page.getByRole('tab', { name: 'General' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByText('Name is required')).toBeVisible();
  });

  test('field errors from the API show on the field and open its tab', async ({
    page,
  }) => {
    await signIn(page, users.admin, '/rules/new');
    await page.getByRole('textbox', { name: 'Name' }).fill(unique('Long text'));
    // The form caps the description at 10000 characters, so a longer one
    // can only come from another client: send it on the way out and let the
    // real API refuse it.
    await page.route('**/api/rules', (route) =>
      route.continue({
        postData: JSON.stringify({
          ...route.request().postDataJSON(),
          description: 'x'.repeat(10_001),
        }),
      }),
    );
    await page.getByRole('tab', { name: 'Protocols and Ports' }).click();
    await page.getByRole('button', { name: 'Create rule' }).click();

    await expect(page.getByText('Please check the form')).toBeVisible();
    await expect(page.getByRole('tab', { name: 'General' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByText(/10000/)).toBeVisible();
    await expect(page).toHaveURL(/\/rules\/new$/);
  });

  test('a duplicate name is reported', async ({ page }) => {
    await signIn(page, users.admin);
    const name = unique('Twin');
    await createRule(page, { name });
    await page.goto('/rules/new');
    await page.getByRole('textbox', { name: 'Name' }).fill(name);
    await page.getByRole('button', { name: 'Create rule' }).click();
    await expect(page.getByText(/Rule already exists/)).toBeVisible();
  });

  test('a rule admin edits a rule', async ({ page }) => {
    await signIn(page, users.admin);
    const name = unique('Edit me');
    await createRule(page, { name });
    await page.getByRole('link', { name: 'Edit' }).click();
    const renamed = `${name} v2`;
    await page.getByRole('textbox', { name: 'Name' }).fill(renamed);
    await page.getByText('Block the connection').click();
    await page.getByRole('button', { name: 'Save' }).click();

    await expect(
      page.getByRole('heading', { name: renamed, level: 2 }),
    ).toBeVisible();
    await expect(page.getByText('Block', { exact: true })).toBeVisible();
    await expect(page.getByText(/version 2/)).toBeVisible();
  });

  test('a save over someone else’s change is refused, then reloads', async ({
    page,
    browser,
  }) => {
    await signIn(page, users.admin);
    const name = unique('Race');
    const id = await createRule(page, { name });

    // A second admin session edits the same rule first.
    const other = await (await browser.newContext()).newPage();
    await signIn(other, users.admin, `/rules/${id}/edit`);
    await page.goto(`/rules/${id}/edit`);

    await other
      .getByRole('textbox', { name: 'Description' })
      .fill('changed elsewhere');
    await other.getByRole('button', { name: 'Save' }).click();
    await expect(other.getByText('Rule saved')).toBeVisible();

    await page.getByRole('textbox', { name: 'Name' }).fill(`${name} late`);
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Changed by someone else')).toBeVisible();
    // The form reloads with the other change.
    await expect(
      page.getByRole('textbox', { name: 'Description' }),
    ).toHaveValue('changed elsewhere');
    await other.context().close();
  });

  test('a rule admin deletes a rule from the list', async ({ page }) => {
    await signIn(page, users.admin);
    const name = unique('Delete me');
    await createRule(page, { name });
    await page.goto(`/rules?search=${encodeURIComponent(name)}`);
    await page.getByRole('button', { name: `Delete ${name}` }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Delete' })
      .click();
    await expect(page.getByText('Rule deleted')).toBeVisible();
    await expect(page.getByText('No rules match.')).toBeVisible();
  });

  test('a viewer reads rules but gets no write actions', async ({ page }) => {
    await signIn(page, users.admin);
    const name = unique('Read only');
    const id = await createRule(page, { name });

    await page.context().clearCookies();
    await signIn(page, users.viewer, `/rules/${id}`);
    await expect(page.getByRole('heading', { name, level: 2 })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Edit' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0);
  });

  test('a viewer who forces the form gets the API refusal', async ({
    page,
  }) => {
    await signIn(page, users.viewer, '/rules/new');
    await page.getByRole('textbox', { name: 'Name' }).fill(unique('Sneaky'));
    await page.getByRole('button', { name: 'Create rule' }).click();
    await expect(
      page.getByText('You do not have permission to do this.', {
        exact: false,
      }),
    ).toBeVisible();
  });
});
