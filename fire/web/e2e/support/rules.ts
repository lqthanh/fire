import { expect, type Page } from '@playwright/test';

/** A name no other test uses. */
export const unique = (prefix: string) =>
  `${prefix} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Fills a tags input: each value then Enter, as a user types them. */
export async function fillTags(page: Page, label: string, values: string[]) {
  const input = page.getByRole('combobox', { name: label });
  for (const value of values) {
    await input.fill(value);
    await input.press('Enter');
  }
  // Close the suggestions so they don't cover the buttons below.
  await input.press('Escape');
}

interface NewRule {
  name: string;
  direction?: 'Inbound' | 'Outbound';
  action?: 'Allow the connection' | 'Block the connection';
  protocol?: 'tcp' | 'udp';
  localPorts?: string[];
  remoteSpecific?: boolean;
}

/** Creates a rule through the form (signed in as a rule admin); returns its id. */
export async function createRule(page: Page, rule: NewRule): Promise<string> {
  await page.goto('/rules/new');
  await page.getByRole('textbox', { name: 'Name' }).fill(rule.name);
  if (rule.direction)
    await page.getByText(rule.direction, { exact: true }).click();
  if (rule.action) await page.getByText(rule.action, { exact: true }).click();
  if (rule.protocol || rule.localPorts) {
    await page.getByRole('tab', { name: 'Protocols and Ports' }).click();
    if (rule.protocol) {
      await page
        .getByText(rule.protocol.toUpperCase(), { exact: true })
        .click();
    }
    if (rule.localPorts) await fillTags(page, 'Local ports', rule.localPorts);
  }
  if (rule.remoteSpecific) {
    await page.getByRole('tab', { name: 'Scope' }).click();
    await page.getByText('These IP addresses').nth(1).click();
  }
  await page.getByRole('button', { name: 'Create rule' }).click();
  await expect(
    page.getByRole('heading', { name: rule.name, level: 2 }),
  ).toBeVisible();
  return page.url().split('/').pop()!;
}
