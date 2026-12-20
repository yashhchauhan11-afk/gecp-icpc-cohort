import { expect, test, type Page } from '@playwright/test';
import SAMPLE_DATA from './fixtures/data.sample.json' with { type: 'json' };

async function mockDataJson(page: Page, payload: unknown = SAMPLE_DATA) {
  await page.route('**/data.json', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(payload),
    });
  });
}

test.describe('Join, Squads, and Trial Sprint flows', () => {
  test('Join page shows three steps, no-phone/email notice, and Check my status lookup', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await mockDataJson(page);
    await page.goto('/join');

    await expect(page.getByRole('heading', { level: 1, name: 'Join the cohort' })).toBeVisible();
    await expect(page.getByText('Never phone numbers or email addresses.', { exact: false })).toBeVisible();
    await expect(page.getByText('GECP-ICPC', { exact: false }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Open registration form' })).toHaveAttribute(
      'href',
      'https://forms.gle/7Y5U7L9o2ftTZgLp8',
    );

    // Verified handle lookup (accepts profile URL or @handle).
    await page.getByLabel('Codeforces handle').fill('https://codeforces.com/profile/AARAV_CP');
    await page.getByRole('button', { name: 'Check my status' }).click();
    await expect(page.getByText('Verified: Aarav Patel (aarav_cp)')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Open my profile' })).toHaveAttribute(
      'href',
      '/u/aarav_cp',
    );

    // Unlisted handle lookup.
    await page.getByLabel('Codeforces handle').fill('@someone_new');
    await page.getByRole('button', { name: 'Check my status' }).click();
    await expect(page.getByText('Handle someone_new is not listed yet.')).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });

  test('Squads page shows verified handles only, sanitizes messages, and fits 390px', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await mockDataJson(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/squads');

    await expect(page.getByRole('heading', { level: 1, name: 'Squads' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'aarav_cp' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'priya_cf' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'dev_patel' })).toBeVisible();
    await expect(page.locator('main')).not.toContainText('unverified_ghost');
    await expect(page.locator('main')).toContainText(
      'Looking for a third teammate comfortable with C++ for weekly contests.',
    );

    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflow).toBe(false);
    expect(consoleErrors).toEqual([]);
  });

  test('Trial Sprint persists 7-day checklist in localStorage across reload', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto('/trial-sprint');
    await expect(page.getByRole('heading', { level: 1, name: 'Trial sprint' })).toBeVisible();
    await expect(page.getByText('localStorage', { exact: false })).toBeVisible();
    await expect(page.getByRole('checkbox')).toHaveCount(7);

    await page.getByRole('checkbox').nth(0).check();
    await page.getByRole('checkbox').nth(2).check();
    await expect(page.getByText('2 / 7 days complete')).toBeVisible();

    await page.reload();
    await expect(page.getByRole('checkbox').nth(0)).toBeChecked();
    await expect(page.getByRole('checkbox').nth(2)).toBeChecked();
    await expect(page.getByText('2 / 7 days complete')).toBeVisible();

    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(page.getByText('0 / 7 days complete')).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });
});
