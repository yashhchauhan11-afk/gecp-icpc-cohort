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

    const jumpNav = page.getByRole('navigation', { name: 'Roadmap steps' });
    await jumpNav.getByRole('link', { name: /C\+\+ STL and fast IO/ }).focus();
    await page.keyboard.press('Tab');
    await expect(jumpNav.getByRole('link', { name: /Implementation/ })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#step-2$/);

    await page.setViewportSize({ width: 390, height: 844 });
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflow).toBe(false);
    expect(consoleErrors).toEqual([]);
  });

  test('Weekly contests page shows empty state, schedule countdown, virtual line, and Home countdown works', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await page.clock.install({ time: new Date('2026-12-19T16:00:00Z') });
    await page.route('**/contests.json', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          thisWeek: { name: '', url: '', note: '', weekStart: '' },
          pastContests: [],
        }),
      });
    });
    await page.goto('/contests');

    await expect(page.getByRole('heading', { level: 1, name: 'Weekly contests' })).toBeVisible();
    const thisWeekPanel = page.getByLabel('This week');
    await expect(thisWeekPanel).toContainText(
      "This week's round will be posted here before the weekly contest.",
    );
    await expect(page.getByRole('link', { name: 'Open the contest' })).toHaveCount(0);
    await expect(page.locator('main')).not.toContainText('codeforces.com/gyms');
    await expect(page.locator('main')).not.toContainText('coming soon');

    await expect(
      page.getByText(
        'Each week we play a past round as a virtual participation: open the contest, choose Virtual participation, and solve for the full duration.',
      ),
    ).toBeVisible();
    await expect(page.getByText('Saturday at 20:00 IST')).toBeVisible();
    await expect(page.getByLabel('Countdown to weekly contest')).toContainText('6d');
    await expect(page.getByText('No past cohort contests have been logged yet.', { exact: false })).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflow).toBe(false);

    // Home countdown continues to work when weeklyContest.link is "".
    await page.goto('/');
    await expect(page.getByLabel('Next weekly contest')).toBeVisible();
    await expect(page.getByLabel('Countdown to weekly contest')).toContainText('6d');
    await expect(page.getByRole('link', { name: 'Contest schedule' })).toHaveAttribute('href', '/contests');

    expect(consoleErrors).toEqual([]);
  });

  test('Weekly contests shows filled This week panel when valid, and hides stale or invalid URLs', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    // 2026-12-20 14:30 IST (09:00 UTC)
    await page.clock.install({ time: new Date('2026-12-20T09:00:00Z') });

    // 1. Valid filled state (6 days old -> not stale; name capped at 80 chars).
    const longName = 'Codeforces Round 990 (Div. 2) Virtual Practice ' + 'X'.repeat(50);
    await page.route('**/contests.json', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          thisWeek: {
            name: longName,
            url: 'https://www.codeforces.com/contest/2050/standings',
            note: 'Start a virtual participation from the contest page.',
            weekStart: '2026-12-14',
          },
          pastContests: [],
        }),
      });
    });

    await page.goto('/contests');
    const thisWeekPanel = page.getByLabel('This week');
    await expect(thisWeekPanel).toContainText(longName.slice(0, 80));
    await expect(thisWeekPanel).not.toContainText(longName);
    await expect(thisWeekPanel).toContainText('Start a virtual participation from the contest page.');
    const openBtn = thisWeekPanel.getByRole('link', { name: 'Open the contest' });
    await expect(openBtn).toHaveAttribute('href', 'https://www.codeforces.com/contest/2050/standings');
    await expect(openBtn).toHaveAttribute('rel', 'noopener noreferrer');

    // 2. Stale weekStart (> 7 days before 2026-12-20 IST, e.g. 2026-12-12 is 8 days ago).
    await page.route('**/contests.json', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          thisWeek: {
            name: 'Stale Round',
            url: 'https://codeforces.com/contest/2040',
            note: 'Start a virtual participation from the contest page.',
            weekStart: '2026-12-12',
          },
          pastContests: [],
        }),
      });
    });
    await page.reload();
    await expect(thisWeekPanel).toContainText(
      "This week's round will be posted here before the weekly contest.",
    );
    await expect(thisWeekPanel.getByRole('link', { name: 'Open the contest' })).toHaveCount(0);

    // 3. Invalid URLs (non-https, wrong host, credentials, non-contest path).
    const invalidUrls = [
      'http://codeforces.com/contest/2050',
      'https://evil.example/contest/2050',
      'https://user:pass@codeforces.com/contest/2050',
      'https://codeforces.com/gyms',
      'javascript:alert(1)',
    ];
    for (const badUrl of invalidUrls) {
      await page.route('**/contests.json', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            thisWeek: {
              name: 'Bad Link Round',
              url: badUrl,
              note: 'Note',
              weekStart: '2026-12-14',
            },
            pastContests: [],
          }),
        });
      });
      await page.reload();
      await expect(thisWeekPanel).toContainText(
        "This week's round will be posted here before the weekly contest.",
      );
      await expect(thisWeekPanel.getByRole('link', { name: 'Open the contest' })).toHaveCount(0);
    }

    expect(consoleErrors).toEqual([]);
  });
});
