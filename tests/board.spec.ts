import { expect, test, type Page } from '@playwright/test';
import SEASON_CONFIG from '../config/season.json' with { type: 'json' };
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

    // Top 5 order: aarav_cp (15), priya_cf (12), dev_patel (10), kabir_mehta (10), meera_joshi (5).
    const links = topSection.locator('a[href^="/u/"]');
    await expect(links).toHaveCount(5);
    await expect(links.nth(0)).toHaveText('Aarav Patel');
    await expect(links.nth(1)).toHaveText('Priya Shah');
    await expect(links.nth(2)).toHaveText('Dev Patel');
    await expect(links.nth(3)).toHaveText('Kabir Mehta');
    await expect(links.nth(4)).toHaveText('Meera Joshi');

    await expect(topSection).not.toContainText('Rohan Shah');
    await expect(topSection).not.toContainText('Zeel Desai');
    await expect(topSection.locator('.sr-only').first()).toContainText('Aarav Patel: 6 quality solves');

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
    await expect(page.locator('#panel-week .sr-only').first()).toContainText('quality solves');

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
    await expect(page.getByLabel('Season weeks').getByRole('listitem')).toHaveCount(27);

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
});
