import { expect, test } from '@playwright/test';

const EXPECTED_STEPS = [
  'C++ STL and fast IO',
  'Implementation',
  'Sorting and greedy',
  'Binary search',
  'Prefix sums',
  'BFS / DFS',
  'Shortest paths',
  'DSU',
  'Basic DP',
  'Number theory',
] as const;

test.describe('Roadmap and Weekly contests pages', () => {
  test('Roadmap renders all 10 numbered steps with valid external links and keyboard navigation', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto('/roadmap');
    await expect(page.getByRole('heading', { level: 1, name: 'Roadmap' })).toBeVisible();

    const stepHeadings = page.locator('ol h2');
    await expect(stepHeadings).toHaveCount(10);
    for (let i = 0; i < EXPECTED_STEPS.length; i++) {
      await expect(stepHeadings.nth(i)).toHaveText(EXPECTED_STEPS[i]);
    }

    // Verify all external links have safe https:// hrefs and rel="noopener noreferrer".
    const extLinks = page.locator('ol a[target="_blank"]');
    const count = await extLinks.count();
    expect(count).toBeGreaterThanOrEqual(30);
    for (let i = 0; i < count; i++) {
      const href = await extLinks.nth(i).getAttribute('href');
      const rel = await extLinks.nth(i).getAttribute('rel');
      expect(href).toMatch(/^https:\/\//);
      expect(rel).toContain('noopener');
      expect(rel).toContain('noreferrer');
    }

    // Keyboard navigation through Roadmap jump nav.
    const jumpNav = page.getByRole('navigation', { name: 'Roadmap steps' });
    await jumpNav.getByRole('link', { name: /C\+\+ STL and fast IO/ }).focus();
    await page.keyboard.press('Tab');
    await expect(jumpNav.getByRole('link', { name: /Implementation/ })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#step-2$/);

    // Mobile 390px overflow check.
    await page.setViewportSize({ width: 390, height: 844 });
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflow).toBe(false);
    expect(consoleErrors).toEqual([]);
  });

  test('Weekly contests page shows schedule, countdown, temporary Gyms link note, and empty past list', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await page.clock.install({ time: new Date('2026-12-19T16:00:00Z') });
    await page.goto('/contests');

    await expect(page.getByRole('heading', { level: 1, name: 'Weekly contests' })).toBeVisible();
    await expect(page.getByText('Saturday at 20:00 IST')).toBeVisible();
    await expect(page.getByLabel('Countdown to weekly contest')).toContainText('6d');
    await expect(page.getByRole('link', { name: 'Open Codeforces gyms' })).toHaveAttribute(
      'href',
      'https://codeforces.com/gyms',
    );
    await expect(page.getByText('dedicated private Codeforces group link is coming soon', { exact: false })).toBeVisible();
    await expect(page.getByText('No past cohort contests have been logged yet.', { exact: false })).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflow).toBe(false);
    expect(consoleErrors).toEqual([]);
  });
});
