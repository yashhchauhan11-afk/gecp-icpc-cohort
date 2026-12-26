import { expect, test, type Page } from '@playwright/test';
import SEASON_CONFIG from '../config/season.json' with { type: 'json' };
import { getSeasonWeekStarts } from '../src/lib/ist';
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

test.describe('Home, Board, and Profile with fixture data.json', () => {
  test('Home shows top-5 with points > 0, tie-breaks by handle, countdown, and empty state', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    // Freeze at 2026-12-19 21:30:00 IST (16:00:00 UTC) so IST week is 2026-12-14.
    await page.clock.install({ time: new Date('2026-12-19T16:00:00Z') });
    await mockDataJson(page);

    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1, name: 'GECP ICPC practice room' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Join the cohort' })).toBeVisible();
    await expect(page.getByLabel('Next weekly contest')).toBeVisible();
    await expect(page.getByLabel('Countdown to weekly contest')).toContainText('6d');

    const topSection = page.getByLabel("This week's top 5 scoreboard");
    await expect(topSection.getByLabel('Balloon rating bands')).toBeVisible();

    // Top 5 order: aarav_cp (15), priya_cf (12), kabir_mehta (10, 8 solves), dev_patel (10, 6 solves), meera_joshi (5).
    const links = topSection.locator('a[href^="/u/"]');
    await expect(links).toHaveCount(5);
    await expect(links.nth(0)).toHaveText('Aarav Patel');
    await expect(links.nth(1)).toHaveText('Priya Shah');
    await expect(links.nth(2)).toHaveText('Kabir Mehta');
    await expect(links.nth(3)).toHaveText('Dev Patel');
    await expect(links.nth(4)).toHaveText('Meera Joshi');

    await expect(topSection).not.toContainText('Rohan Shah');
    await expect(topSection).not.toContainText('Zeel Desai');
    await expect(topSection.locator('.sr-only').first()).toContainText(
      'Aarav Patel: 1 problem rated 800, 1 rated 900 to 1000, 1 rated 1100 to 1200, 2 rated 1300 to 1400, 1 rated 1500 to 1700.',
    );

    // Empty data.json renders empty state inviting people to join.
    await mockDataJson(page, { ...SAMPLE_DATA, members: [] });
    await page.reload();
    await expect(
      page.getByText(
        'No one is on the board yet. Be the first name here. The first 15 members get a Founding member badge.',
      ),
    ).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });

  test('Board supports keyboard tab switching, year filter, legend, and screen-reader summaries', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await page.clock.install({ time: new Date('2026-12-19T16:00:00Z') });
    await mockDataJson(page);
    await page.goto('/board');

    await expect(page.getByRole('heading', { level: 1, name: 'Scoreboard' })).toBeVisible();
    await expect(page.getByLabel('Balloon rating bands')).toBeVisible();

    const weekTab = page.getByRole('tab', { name: 'This week' });
    const seasonTab = page.getByRole('tab', { name: 'Season' });

    await expect(weekTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#panel-week')).toContainText('Aarav Patel');
    await expect(page.locator('#panel-week .sr-only').first()).toContainText('1 problem rated 800');

    // Keyboard navigation between tabs.
    await weekTab.focus();
    await page.keyboard.press('ArrowRight');
    await expect(seasonTab).toBeFocused();
    await expect(seasonTab).toHaveAttribute('aria-selected', 'true');

    await expect(page.locator('#panel-season')).toContainText('Consistency (40)');
    await expect(page.locator('#panel-season')).toContainText('78.5');

    // Filter by year.
    await page.getByLabel('Year').selectOption('3rd Year');
    await expect(page.locator('#panel-season')).toContainText('Priya Shah');
    await expect(page.locator('#panel-season')).toContainText('Meera Joshi');
    await expect(page.locator('#panel-season')).not.toContainText('Aarav Patel');

    // Mobile 390px overflow check on Board.
    await page.setViewportSize({ width: 390, height: 844 });
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflow).toBe(false);
    expect(consoleErrors).toEqual([]);
  });

  test('Profile at /u/:handle shows rating line, streak, badges, weekly bars, and season heatmap', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await mockDataJson(page);
    await page.goto('/u/AARAV_CP');

    await expect(page.getByRole('heading', { level: 1, name: 'Aarav Patel' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Codeforces profile' })).toHaveAttribute(
      'href',
      'https://codeforces.com/profile/aarav_cp',
    );
    await expect(page.getByLabel('Rating and streak summary')).toContainText('1410');
    await expect(page.getByLabel('Rating and streak summary')).toContainText('3 weeks');
    await expect(page.getByLabel('Rating and streak summary')).toContainText('3-week streak');
    await expect(page.getByLabel('Weekly practice bars')).toContainText('Week of 4 Jan');
    await expect(page.getByLabel('Season solve heatmap')).toContainText(
      `${SEASON_CONFIG.start} to ${SEASON_CONFIG.end}`,
    );
    const expectedSeasonWeeks = getSeasonWeekStarts(SEASON_CONFIG.start, SEASON_CONFIG.end).length;
    await expect(page.getByLabel('Season weeks').getByRole('listitem')).toHaveCount(
      expectedSeasonWeeks,
    );

    expect(consoleErrors).toEqual([]);
  });

  test('renders Unrated and never null for a member with null rating on Board and Profile', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    await page.clock.install({ time: new Date('2026-12-19T16:00:00Z') });
    await mockDataJson(page);

    await page.goto('/board');
    await expect(page.locator('#panel-week')).toContainText('Zeel Desai');
    await expect(page.locator('#panel-week')).toContainText('Unrated');
    await expect(page.locator('#panel-week')).not.toContainText('null');

    await page.getByRole('tab', { name: 'Season' }).click();
    await expect(page.locator('#panel-season')).toContainText('Zeel Desai');
    await expect(page.locator('#panel-season')).toContainText('Unrated');
    await expect(page.locator('#panel-season')).not.toContainText('null');

    await page.goto('/u/zeel_zero');
    await expect(page.getByRole('heading', { level: 1, name: 'Zeel Desai' })).toBeVisible();
    await expect(page.getByLabel('Rating and streak summary')).toContainText('Unrated');
    await expect(page.getByLabel('Rating and streak summary')).not.toContainText('Peak');
    await expect(page.locator('main')).not.toContainText('null');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Profile explains skipped unrated/below-floor solves, handles missing fields, and skipped-only weeks leave scores untouched', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await page.clock.install({ time: new Date('2027-01-20T16:00:00Z') });

    const baselineMember = {
      handle: 'skip_tester',
      name: 'Kiran Rao',
      year: '2nd Year',
      verified: true,
      verifiedOn: '2026-12-18',
      rating: 1300,
      maxRating: 1320,
      weeks: [
        {
          start: '2027-01-04',
          solves: 5,
          contests: 0,
          upsolves: 0,
          balloons: [2, 2, 3, 3, 4],
        },
      ],
      streakWeeks: 1,
      badges: ['Verified'],
      score: {
        consistency: 10,
        contests: 0,
        growth: 0,
        mock: 5,
        total: 15,
      },
    };

    // 1) Missing skippedUnrated / skippedBelowFloor fields are treated as 0 (no notice shown).
    await mockDataJson(page, {
      ...SAMPLE_DATA,
      members: [baselineMember],
    });
    await page.goto('/u/skip_tester');
    await expect(page.getByRole('heading', { level: 1, name: 'Kiran Rao' })).toBeVisible();
    await expect(page.getByLabel('Accepted problems not counted')).toHaveCount(0);
    await expect(page.getByLabel('Rating and streak summary')).toContainText('1 week');
    await expect(page.getByLabel('Rating and streak summary')).toContainText('15.0 / 100');
    await expect(page.getByRole('listitem', { name: 'Week of 2027-01-11: 0 quality solves' })).toBeVisible();

    // 2) Adding a skipped-only week with both skippedUnrated=2 and skippedBelowFloor=3 shows both lines & link.
    await mockDataJson(page, {
      ...SAMPLE_DATA,
      members: [
        {
          ...baselineMember,
          weeks: [
            ...baselineMember.weeks,
            {
              start: '2027-01-11',
              solves: 0,
              contests: 0,
              upsolves: 0,
              balloons: [],
              skippedUnrated: 2,
              skippedBelowFloor: 3,
            },
          ],
        },
      ],
    });
    await page.reload();
    const notice = page.getByLabel('Accepted problems not counted');
    await expect(notice).toBeVisible();
    await expect(notice).toContainText(
      '2 accepted problems have no Codeforces rating yet. They count automatically when a rating appears.',
    );
    await expect(notice).toContainText(
      '3 accepted problems are below the quality level for your rating. They do not count.',
    );
    // Heatmap, streak, and season score remain unchanged for the skipped-only week.
    await expect(page.getByLabel('Rating and streak summary')).toContainText('1 week');
    await expect(page.getByLabel('Rating and streak summary')).toContainText('15.0 / 100');
    await expect(page.getByRole('listitem', { name: 'Week of 2027-01-11: 0 quality solves' })).toBeVisible();

    const whatCountsLink = notice.getByRole('link', { name: 'See what counts' });
    await expect(whatCountsLink).toHaveAttribute('href', '/selection#what-counts');
    await whatCountsLink.click();
    await expect(page).toHaveURL(/\/selection#what-counts$/);
    await expect(page.locator('#heading-what-counts')).toBeFocused();

    // 3) Only unrated > 0 hides below-floor line; only below-floor > 0 hides unrated line.
    await mockDataJson(page, {
      ...SAMPLE_DATA,
      members: [
        {
          ...baselineMember,
          weeks: [
            {
              start: '2027-01-04',
              solves: 5,
              contests: 0,
              upsolves: 0,
              balloons: [2, 2, 3, 3, 4],
              skippedUnrated: 1,
              skippedBelowFloor: 0,
            },
          ],
        },
      ],
    });
    await page.goto('/u/skip_tester');
    await expect(page.getByLabel('Accepted problems not counted')).toContainText(
      '1 accepted problems have no Codeforces rating yet. They count automatically when a rating appears.',
    );
    await expect(page.getByLabel('Accepted problems not counted')).not.toContainText(
      'below the quality level',
    );

    expect(consoleErrors).toEqual([]);
  });
});
