import { expect, test, type Page } from '@playwright/test';
import SEASON_CONFIG from '../config/season.json' with { type: 'json' };
import {
  formatSeasonRangeLabel,
  getCurrentSeasonWeekNumber,
  getSeasonSelectionMonthShortLabel,
} from '../src/lib/ist';
import SAMPLE_DATA from './fixtures/data.sample.json' with { type: 'json' };

async function mockDataJson(page: Page, payload: unknown) {
  await page.route('**/data.json', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(payload),
    });
  });
}

test.describe('P19 Fair scoring and dynamic season dates', () => {
  test('Season tab shows unscored mock dash, legend line, Week N of M, singular week, early notice, and tie-breakers', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    // Freeze on 2026-12-26T10:00:00Z -> Week 1 of M in IST
    const frozenNow = new Date('2026-12-26T10:00:00Z');
    await page.clock.install({ time: frozenNow });

    const payload = {
      ...SAMPLE_DATA,
      season: {
        start: SEASON_CONFIG.start,
        end: SEASON_CONFIG.end,
        weeksCounted: 1,
      },
      members: [
        {
          ...SAMPLE_DATA.members[0],
          handle: 'unscored_zero',
          name: 'Zero Solves',
          verifiedOn: '2026-12-18',
          weeks: [
            {
              start: '2026-12-21',
              solves: 0,
              contests: 0,
              upsolves: 0,
              balloons: [],
              skippedUnrated: 0,
              skippedBelowFloor: 0,
            },
          ],
          score: {
            consistency: 20.0,
            contests: 0.0,
            growth: 0.0,
            mock: null,
            total: 20.0,
          },
        },
        {
          ...SAMPLE_DATA.members[1],
          handle: 'tied_weekly_low',
          name: 'Contest Only Tie',
          verifiedOn: '2026-12-18',
          weeks: [
            {
              start: '2026-12-21',
              solves: 0,
              contests: 1,
              upsolves: 0,
              balloons: [],
              skippedUnrated: 0,
              skippedBelowFloor: 0,
            },
          ],
          score: {
            consistency: 16.0,
            contests: 1.5,
            growth: 0.0,
            mock: null,
            total: 17.5,
          },
        },
        {
          ...SAMPLE_DATA.members[2],
          handle: 'tied_weekly_high',
          name: 'Five Solves Tie',
          verifiedOn: '2026-12-22',
          weeks: [
            {
              start: '2026-12-21',
              solves: 5,
              contests: 0,
              upsolves: 0,
              balloons: [0, 0, 1, 1, 2],
              skippedUnrated: 0,
              skippedBelowFloor: 0,
            },
          ],
          score: {
            consistency: 16.0,
            contests: 1.5,
            growth: 0.0,
            mock: null,
            total: 17.5,
          },
        },
        {
          ...SAMPLE_DATA.members[3],
          handle: 'tied_with_solves',
          name: 'Has Solves',
          verifiedOn: '2026-12-22', // Verified later, but has 4 solves -> ranks higher on tie!
          weeks: [
            {
              start: '2026-12-21',
              solves: 4,
              contests: 0,
              upsolves: 0,
              balloons: [0, 0, 1, 1],
              skippedUnrated: 0,
              skippedBelowFloor: 0,
            },
          ],
          score: {
            consistency: 20.0,
            contests: 0.0,
            growth: 0.0,
            mock: null,
            total: 20.0,
          },
        },
      ],
    };

    await mockDataJson(page, payload);
    await page.goto('/board');

    // Header top strip reads season dates from config/season.json
    const expectedRangeLabel = formatSeasonRangeLabel(SEASON_CONFIG.start, SEASON_CONFIG.end);
    await expect(page.getByText('MADE BY YASH CHAUHAN').locator('..')).toContainText(
      expectedRangeLabel,
    );

    // Weekly tab tie-breaker: Five Solves Tie (5 pts, 5 solves) beats Contest Only Tie (5 pts, 0 solves)
    const weeklyRows = page.locator('#panel-week tbody tr');
    await expect(weeklyRows).toHaveCount(4);
    await expect(weeklyRows.nth(0)).toContainText('Five Solves Tie');
    await expect(weeklyRows.nth(1)).toContainText('Contest Only Tie');

    await page.getByRole('tab', { name: 'Season' }).click();

    const weekInfo = getCurrentSeasonWeekNumber(SEASON_CONFIG.start, SEASON_CONFIG.end, frozenNow);
    await expect(page.locator('#main-content')).toContainText(
      `${SEASON_CONFIG.start} to ${SEASON_CONFIG.end} · Week ${weekInfo.weekNumber} of ${weekInfo.totalWeeks} (1 week counted)`,
    );

    const seasonPanel = page.locator('#panel-season');
    await expect(seasonPanel).toContainText('Early season: scores can change a lot in the first weeks.');
    await expect(seasonPanel).toContainText('— means not scored yet.');

    // Unscored mock renders "—", never "null"
    const desktopRows = seasonPanel.locator('tbody tr');
    await expect(desktopRows).toHaveCount(4);
    await expect(desktopRows.nth(0)).toContainText('Has Solves');
    await expect(desktopRows.nth(1)).toContainText('Zero Solves');
    await expect(desktopRows.nth(0).locator('td').nth(7)).toHaveText('—');
    await expect(desktopRows.nth(1).locator('td').nth(7)).toHaveText('—');
    await expect(seasonPanel).not.toContainText('null');

    // Weekly tab tie-breaker puts Has Solves above Zero Solves (when weekly points tie)
    // Test when weeksCounted >= 4 -> early season notice disappears
    await mockDataJson(page, {
      ...payload,
      season: { ...payload.season, weeksCounted: 4 },
    });
    await page.reload();
    await page.getByRole('tab', { name: 'Season' }).click();
    await expect(page.locator('#main-content')).toContainText('(4 weeks counted)');
    await expect(page.locator('#panel-season')).not.toContainText(
      'Early season: scores can change a lot in the first weeks.',
    );

    // 390px check
    await page.setViewportSize({ width: 390, height: 844 });
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflow).toBe(false);
    expect(consoleErrors).toEqual([]);
  });

  test('Profile shows Needs 16 solves when under 16 solves, dash for null mock, and reads season dates from config', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await mockDataJson(page, SAMPLE_DATA);
    await page.goto('/u/zeel_zero');

    await expect(page.getByText('Needs 16 solves')).toBeVisible();
    await expect(page.getByText('— means not scored yet')).toBeVisible();
    await expect(page.locator('#main-content')).toContainText(
      `${SEASON_CONFIG.start} to ${SEASON_CONFIG.end}`,
    );

    // Member with >= 16 season solves does not see "Needs 16 solves"
    await mockDataJson(page, {
      ...SAMPLE_DATA,
      members: [
        {
          ...SAMPLE_DATA.members[0],
          weeks: [
            {
              start: '2026-12-21',
              solves: 10,
              contests: 0,
              upsolves: 0,
              balloons: [0, 0, 0, 0, 0, 1, 1, 1, 1, 1],
              skippedUnrated: 0,
              skippedBelowFloor: 0,
            },
            {
              start: '2026-12-28',
              solves: 8,
              contests: 0,
              upsolves: 0,
              balloons: [2, 2, 2, 2, 3, 3, 3, 3],
              skippedUnrated: 0,
              skippedBelowFloor: 0,
            },
          ],
          score: {
            consistency: 40.0,
            contests: 0.0,
            growth: 10.0,
            mock: 12.0,
            total: 62.0,
          },
        },
      ],
    });
    await page.goto('/u/aarav_cp');
    await expect(page.getByText('Needs 16 solves')).toHaveCount(0);
    await expect(page.getByText('12.0/15')).toBeVisible();
    await expect(page.getByText('— means not scored yet')).toHaveCount(0);

    // /selection timeline dates read from config/season.json
    await page.goto('/selection');
    await expect(page.locator('#timeline')).toContainText(
      `${SEASON_CONFIG.start} to ${SEASON_CONFIG.end}:`,
    );
    await expect(page.locator('#timeline')).toContainText(
      `${getSeasonSelectionMonthShortLabel(SEASON_CONFIG.end)}:`,
    );

    expect(consoleErrors).toEqual([]);
  });
});
