import { expect, test, type Page } from '@playwright/test';
import SEASON_CONFIG from '../config/season.json' with { type: 'json' };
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

function parseRgbOrHex(color: string): [number, number, number] {
  const trimmed = color.trim();
  const rgbMatch = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(trimmed);
  if (rgbMatch) {
    return [Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3])];
  }
  let clean = trimmed.replace(/^#/, '');
  if (clean.length === 3) {
    clean = clean
      .split('')
      .map((ch) => ch + ch)
      .join('');
  }
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(rgbA: [number, number, number], rgbB: [number, number, number]): number {
  const l1 = relativeLuminance(rgbA);
  const l2 = relativeLuminance(rgbB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function buildThreeMemberFixture() {
  return {
    ...SAMPLE_DATA,
    members: [
      {
        ...SAMPLE_DATA.members[0], // aarav_cp, 2026-12-18, 6 solves -> 15 pts
        badges: ['Verified', 'Founding member'],
      },
      {
        // Later verifiedOn than zoe_zero, tied at 0 points -> tests verifiedOn asc tie-break
        ...SAMPLE_DATA.members[6], // zeel_zero -> 0 pts
        handle: 'amy_new',
        name: 'Amy New',
        verifiedOn: '2026-12-20',
        badges: ['Verified', 'Founding member'],
      },
      {
        // Earlier verifiedOn than amy_new even though handle zoe_zero > amy_new
        ...SAMPLE_DATA.members[6],
        handle: 'zoe_early',
        name: 'Zoe Early',
        verifiedOn: '2026-12-17',
        badges: ['Verified', 'Founding member'],
      },
    ],
  };
}

test.describe('P10 early board, example panel, and Founding member badge', () => {
  test('0 verified members: shows empty copy, hides counters, shows dashed Example board without /u/ links', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.clock.install({ time: new Date('2026-12-19T16:00:00Z') });
    await mockDataJson(page, { ...SAMPLE_DATA, members: [] });

    for (const route of ['/', '/board']) {
      await page.goto(route);
      await expect(
        page.getByText(
          'No one is on the board yet. Be the first name here. The first 15 members get a Founding member badge.',
        ),
      ).toBeVisible();
      await expect(page.getByLabel('Cohort counters')).toHaveCount(0);

      const examplePanel = page.getByLabel('Example board (not real members)');
      await expect(examplePanel).toBeVisible();
      await expect(examplePanel).toContainText(
        'This is how the board looks once people join. Be the first real name here.',
      );
      await expect(examplePanel.getByText('Example A', { exact: true })).toBeVisible();
      await expect(examplePanel.getByText('Example B', { exact: true })).toBeVisible();
      await expect(examplePanel.getByText('Example C', { exact: true })).toBeVisible();
      await expect(examplePanel.getByText('Example D', { exact: true })).toBeVisible();
      await expect(examplePanel.getByText('Example', { exact: true })).toHaveCount(4);
      await expect(examplePanel.locator('a[href^="/u/"]')).toHaveCount(0);
      await expect(examplePanel.getByRole('link', { name: 'Join the cohort' })).toBeVisible();

      const borderStyle = await examplePanel.evaluate((el) => getComputedStyle(el).borderTopStyle);
      expect(borderStyle).toBe('dashed');
      const hiddenRows = examplePanel.locator('> div[aria-hidden="true"]');
      await expect(hiddenRows).toHaveCount(1);
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('3 verified members: shows Home Newest members, counters, Example board, tie-break by verifiedOn, and Founding badge', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.clock.install({ time: new Date('2026-12-19T16:00:00Z') });
    await mockDataJson(page, buildThreeMemberFixture());

    await page.goto('/');
    const counters = page.getByLabel('Cohort counters');
    await expect(counters).toContainText('3 members joined');
    await expect(counters).toContainText('6 quality solves this week');

    const newest = page.getByLabel('Newest members');
    await expect(newest).toBeVisible();
    await expect(newest).toContainText('Amy New');
    await expect(newest).toContainText('amy_new');
    await expect(newest).toContainText('1st Year');
    await expect(newest).toContainText('Zoe Early');
    await expect(newest).toContainText('zoe_early');
    await expect(newest).toContainText('1st Year');
    await expect(newest).not.toContainText('Joined');
    await expect(newest).not.toContainText('Example A');

    // Example panel still appears below real content because 3 < exampleUntilMembers (5)
    await expect(page.getByLabel('Example board (not real members)')).toBeVisible();

    // Board shows zero-point rows, verifiedOn asc tie-break (zoe_early before amy_new), and Founding member badge
    await page.goto('/board');
    const weekTableRows = page.locator('#panel-week tbody tr');
    await expect(weekTableRows).toHaveCount(3);
    await expect(weekTableRows.nth(0)).toContainText('Aarav Patel');
    await expect(weekTableRows.nth(0)).toContainText('Founding member');
    await expect(weekTableRows.nth(1)).toContainText('Zoe Early');
    await expect(weekTableRows.nth(2)).toContainText('Amy New');
    await expect(weekTableRows.nth(1)).toContainText('Founding member');
    await expect(page.getByLabel('Example board (not real members)')).toBeVisible();

    // Profile displays Founding member badge
    await page.goto('/u/zoe_early');
    await expect(page.getByLabel('Rating and streak summary')).toContainText('Founding member');

    // When solves = 0, weekly solves counter hides cleanly while members joined counter remains
    const zeroSolvesFixture = {
      ...SAMPLE_DATA,
      members: [
        {
          ...SAMPLE_DATA.members[6],
          handle: 'zoe_early',
          name: 'Zoe Early',
          verifiedOn: '2026-12-17',
          badges: ['Verified', 'Founding member'],
        },
      ],
    };
    await mockDataJson(page, zeroSolvesFixture);
    await page.goto('/');
    await expect(page.getByLabel('Cohort counters')).toContainText('1 member joined');
    await expect(page.getByLabel('Cohort counters')).not.toContainText('quality solve');

    expect(consoleErrors).toEqual([]);
  });

  test('at or above threshold (6 members): hides Example board on / and /board', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-19T16:00:00Z') });
    const sixMembers = {
      ...SAMPLE_DATA,
      members: SAMPLE_DATA.members.slice(0, 6).map((m) => ({
        ...m,
        badges: [...m.badges, 'Founding member'],
      })),
    };
    expect(sixMembers.members.length).toBeGreaterThanOrEqual(
      SEASON_CONFIG.earlyBoard?.exampleUntilMembers ?? 5,
    );
    await mockDataJson(page, sixMembers);

    await page.goto('/');
    await expect(page.getByLabel('Cohort counters')).toContainText('6 members joined');
    await expect(page.getByLabel('Newest members')).toHaveCount(0);
    await expect(page.getByLabel('Example board (not real members)')).toHaveCount(0);

    await page.goto('/board');
    await expect(page.locator('#panel-week tbody tr')).toHaveCount(6);
    await expect(page.getByLabel('Example board (not real members)')).toHaveCount(0);
  });

  test('Founding member copy, Privacy disclosure, both-theme contrast, and 360px overflow checks', async ({
    page,
  }) => {
    await page.clock.install({ time: new Date('2026-12-19T16:00:00Z') });
    await mockDataJson(page, { ...SAMPLE_DATA, members: [] });
    await page.emulateMedia({ colorScheme: 'dark' });

    await page.goto('/join');
    await expect(page.locator('main')).toContainText(
      'It is a thank-you for joining early. It does not change your score or team selection.',
    );
    await expect(page.locator('main')).toContainText('15 members');
    await expect(page.locator('main')).toContainText('31 Jan 2027');

    await page.goto('/selection');
    await expect(page.locator('#fair-play-and-rules')).toContainText(
      'It is a thank-you for joining early. It does not change your score or team selection.',
    );
    await expect(page.locator('#fair-play-and-rules')).toContainText(
      'On the board, equal scores are listed by join date. This does not affect team selection.',
    );

    await page.goto('/privacy');
    await expect(page.locator('main')).not.toContainText('join date');
    await expect(page.locator('main')).toContainText('Founding member badge');

    // Contrast & 360px mobile overflow checks with example board + counters visible
    await mockDataJson(page, buildThreeMemberFixture());
    for (const theme of ['dark', 'light'] as const) {
      await page.goto('/board');
      if (theme === 'light') {
        await page.getByRole('button', { name: /Switch to light theme/i }).click();
      }
      const vals = await page.evaluate(() => {
        const s = getComputedStyle(document.documentElement);
        return {
          bg: s.getPropertyValue('--bg').trim(),
          surface: s.getPropertyValue('--surface').trim(),
          text: s.getPropertyValue('--text').trim(),
          muted: s.getPropertyValue('--muted').trim(),
        };
      });
      expect(
        contrastRatio(parseRgbOrHex(vals.text), parseRgbOrHex(vals.bg)),
        `${theme} text on bg`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(parseRgbOrHex(vals.muted), parseRgbOrHex(vals.bg)),
        `${theme} muted on example panel bg`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(parseRgbOrHex(vals.text), parseRgbOrHex(vals.surface)),
        `${theme} text on surface`,
      ).toBeGreaterThanOrEqual(4.5);
    }

    await page.setViewportSize({ width: 360, height: 740 });
    for (const route of ['/', '/board']) {
      await page.goto(route);
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(hasOverflow, `overflow at 360px on ${route}`).toBe(false);
    }
  });
});
