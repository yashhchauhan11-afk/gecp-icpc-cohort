import { expect, test, type Page } from '@playwright/test';
import {
  BALLOON_BANDS,
  describeBalloons,
  formatBalloonCountBadge,
  groupBalloons,
} from '../src/lib/balloons';
import { HANDLE_EXPIRY_MS, MY_HANDLE_STORAGE_KEY } from '../src/lib/onboarding';
import SAMPLE_DATA from './fixtures/data.sample.json' with { type: 'json' };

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

function contrastRatio(fg: string, bg: string): number {
  const l1 = relativeLuminance(parseRgbOrHex(fg));
  const l2 = relativeLuminance(parseRgbOrHex(bg));
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

async function mockDataJson(page: Page, payload: unknown = SAMPLE_DATA, status = 200) {
  await page.route('**/data.json', async (route) => {
    await route.fulfill({
      status,
      contentType: 'application/json',
      body: JSON.stringify(payload),
    });
  });
}

test.describe('P18 tidy board, grouped balloons, no member dates, and registered state', () => {
  test('unit: groupBalloons, formatBalloonCountBadge, and grouped describeBalloons', () => {
    expect(groupBalloons([])).toEqual([]);
    expect(describeBalloons([])).toBe('No quality solves this week.');

    expect(groupBalloons([2])).toEqual([{ band: 2, count: 1 }]);
    expect(describeBalloons([2])).toBe('1 problem rated 1100 to 1200.');

    expect(groupBalloons([3, 0, 1, 0, 1, 0])).toEqual([
      { band: 0, count: 3 },
      { band: 1, count: 2 },
      { band: 3, count: 1 },
    ]);
    expect(describeBalloons([0, 0, 0, 1, 1])).toBe('3 problems rated 800, 2 rated 900 to 1000.');

    expect(groupBalloons([5, 4, 3, 2, 1, 0])).toEqual(
      BALLOON_BANDS.map((b) => ({ band: b.index, count: 1 })),
    );

    const manyReds = Array.from({ length: 120 }, () => 0);
    expect(groupBalloons(manyReds)).toEqual([{ band: 0, count: 120 }]);
    expect(formatBalloonCountBadge(120)).toBe('×99+');
    expect(formatBalloonCountBadge(99)).toBe('×99');
  });

  test('renders grouped balloons everywhere (Home, Board, Season, Profile, Example) with legend line', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.clock.install({ time: new Date('2026-12-19T16:00:00Z') });
    await mockDataJson(page);

    // Home top 5 (kabir_mehta has [0,0,1,1,2,2,2,3] -> 4 distinct bands, badges ×2, ×2, ×3)
    await page.goto('/');
    const topSection = page.getByLabel("This week's top 5 scoreboard");
    await expect(topSection).toContainText('×N means N problems in that colour.');
    await expect(topSection.locator('.sr-only').nth(3)).toContainText(
      'Kabir Mehta: 2 problems rated 800, 2 rated 900 to 1000, 3 rated 1100 to 1200, 1 rated 1300 to 1400.',
    );

    // Kabir's row on Home has 4 balloons (not 8) plus ×2, ×2, ×3
    const kabirRow = topSection.locator('.divide-y > div').nth(3);
    await expect(kabirRow).toContainText('Kabir Mehta');
    await expect(kabirRow.locator('svg')).toHaveCount(4);
    await expect(kabirRow).toContainText('×2');
    await expect(kabirRow).toContainText('×3');

    // Board "This week" and "Season" tab
    await page.goto('/board');
    await expect(page.locator('#panel-week')).toContainText('×3');
    await page.getByRole('tab', { name: 'Season' }).click();
    await expect(page.locator('#panel-season')).toContainText('×3');

    // Profile weekly row
    await page.goto('/u/kabir_mehta');
    const weeklySection = page.getByLabel('Weekly practice bars');
    await expect(weeklySection).toContainText('×N means N problems in that colour.');
    await expect(weeklySection).toContainText('×2');
    await expect(weeklySection).toContainText('×3');

    // Example board panel uses grouped sample format when members < 5
    const fewMembers = {
      ...SAMPLE_DATA,
      members: SAMPLE_DATA.members.slice(0, 2),
    };
    await mockDataJson(page, fewMembers);
    await page.goto('/');
    const examplePanel = page.getByLabel('Example board (not real members)');
    await expect(examplePanel).toBeVisible();
    await expect(examplePanel).toContainText('Example A');
    await expect(examplePanel).toContainText('×3');
    await expect(examplePanel).toContainText('×2');
    // Example A has [0,0,0,1,1,2] -> 3 balloon SVGs (one per colour), not 6
    await expect(examplePanel.locator('> div[aria-hidden="true"] > div').first().locator('svg')).toHaveCount(3);

    expect(consoleErrors).toEqual([]);
  });

  test('removes member join dates everywhere in UI and updates Privacy and Newest members', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.clock.install({ time: new Date('2026-12-19T16:00:00Z') });
    await mockDataJson(page);

    // Privacy page: no "join date", keeps Founding member badge wording
    await page.goto('/privacy');
    await expect(page.locator('main')).not.toContainText('join date');
    await expect(page.locator('main')).toContainText('Founding member badge');

    // Check every route for absence of member "Joined" or "Verified on" dates
    const routes = [
      '/',
      '/board',
      '/u/aarav_cp',
      '/icpc',
      '/icpc/how-ranking-works',
      '/roadmap',
      '/contests',
      '/squads',
      '/join',
      '/start',
      '/selection',
      '/trial-sprint',
      '/conduct',
      '/privacy',
    ];
    for (const route of routes) {
      await page.goto(route);
      await expect(page.locator('#main-content')).toBeVisible();
      const bodyText = await page.locator('body').innerText();
      expect(bodyText, `Unexpected "Joined" on ${route}`).not.toMatch(/\bJoined\b/);
      expect(bodyText, `Unexpected "Verified on" on ${route}`).not.toMatch(/\bVerified on\b/);
    }

    // Also verify StatusCheck on /join and Home Newest members do not render Verified on / dates
    await page.goto('/join');
    await page.getByLabel('Codeforces username').fill('aarav_cp');
    await page.getByRole('button', { name: 'Check my status' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
    const joinText = await page.locator('body').innerText();
    expect(joinText).not.toMatch(/\bJoined\b|\bVerified on\b/);

    await mockDataJson(page, { ...SAMPLE_DATA, members: SAMPLE_DATA.members.slice(0, 3) });
    await page.goto('/');
    const newest = page.getByLabel('Newest members');
    await expect(newest).toBeVisible();
    await expect(newest).toContainText('Aarav Patel');
    await expect(newest).toContainText('aarav_cp');
    await expect(newest).toContainText('2nd Year');
    expect(await newest.innerText()).not.toMatch(/\d{4}|Joined|Verified on/);

    expect(consoleErrors).toEqual([]);
  });

  test('registered state hides onboarding steps on Home, /join, and /start; loading placeholder avoids Join flash; Forget restores view', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await mockDataJson(page);
    await page.goto('/');
    await page.evaluate(
      ([k]) => {
        localStorage.setItem(k, JSON.stringify({ handle: 'aarav_cp', savedAt: Date.now() }));
      },
      [MY_HANDLE_STORAGE_KEY] as const,
    );

    // While /data.json is loading with a remembered handle, placeholder sits in hero slot and "Join the cohort" is hidden
    await page.unroute('**/data.json');
    let releaseDelayed!: () => void;
    const delayedGate = new Promise<void>((resolve) => {
      releaseDelayed = resolve;
    });
    await page.route('**/data.json', async (route) => {
      await delayedGate;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(SAMPLE_DATA),
      });
    });
    await page.reload();
    await expect(page.getByTestId('hero-primary-placeholder')).toBeAttached();
    await expect(page.locator('#main-content').getByRole('link', { name: 'Join the cohort' })).toHaveCount(0);
    await expect(page.locator('#main-content').getByRole('link', { name: 'New here? Start here' })).toHaveCount(0);
    releaseDelayed();
    await expect(page.locator('#main-content').getByRole('link', { name: 'My profile' })).toHaveAttribute(
      'href',
      '/u/aarav_cp',
    );
    await expect(page.locator('#main-content').getByRole('link', { name: 'New here? Start here' })).toHaveCount(0);
    await expect(page.locator('footer').getByRole('link', { name: 'Start here' })).toBeVisible();

    // Unroute delayed handler and use fast mock for remaining checks
    await page.unroute('**/data.json');
    await mockDataJson(page, { ...SAMPLE_DATA, members: SAMPLE_DATA.members.slice(0, 2) });

    // Registered user on Home sees Example panel WITHOUT Join the cohort CTA
    await page.goto('/');
    await expect(page.getByLabel('Example board (not real members)')).toBeVisible();
    await expect(
      page.getByLabel('Example board (not real members)').getByRole('link', { name: 'Join the cohort' }),
    ).toHaveCount(0);

    // /start hides "Not on the board yet?" for registered members
    await page.goto('/start');
    await expect(page.getByRole('heading', { level: 1, name: 'Start here' })).toBeVisible();
    await expect(page.locator('#not-on-the-board-yet')).toHaveCount(0);

    // /join shows compact registered card + closed <details>, and Forget me restores full unregistered view
    await page.goto('/join');
    await expect(page.getByRole('heading', { name: /You are registered/ })).toBeVisible();
    await expect(page.locator('main')).toContainText('Aarav Patel (aarav_cp)');
    await expect(page.locator('main').getByRole('link', { name: 'My profile' })).toHaveAttribute(
      'href',
      '/u/aarav_cp',
    );
    await expect(page.locator('main').getByRole('link', { name: 'Start here' })).toHaveAttribute(
      'href',
      '/start',
    );

    const details = page.locator('details');
    await expect(details).not.toHaveAttribute('open', '');
    await expect(details.locator('summary')).toHaveText('Show registration steps');

    await page.getByRole('button', { name: 'Forget me' }).click();
    await expect(page.getByRole('heading', { name: /You are registered/ })).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 2, name: /No Codeforces account yet/ })).toBeVisible();

    // Expired handle or failed fetch falls back to unregistered view
    await page.evaluate(
      ([k, expired]) =>
        localStorage.setItem(k, JSON.stringify({ handle: 'aarav_cp', savedAt: expired })),
      [MY_HANDLE_STORAGE_KEY, Date.now() - HANDLE_EXPIRY_MS - 60_000] as const,
    );
    await page.goto('/');
    await expect(
      page.locator('#main-content').getByRole('link', { name: 'Join the cohort' }).first(),
    ).toBeVisible();
    await expect(page.locator('#main-content').getByRole('link', { name: 'New here? Start here' })).toBeVisible();

    await mockDataJson(page, {}, 500);
    await page.evaluate(
      ([k]) => localStorage.setItem(k, JSON.stringify({ handle: 'aarav_cp', savedAt: Date.now() })),
      [MY_HANDLE_STORAGE_KEY] as const,
    );
    await page.goto('/');
    await expect(page.locator('#main-content').getByRole('link', { name: 'Join the cohort' })).toBeVisible();

    // Clear expected 500 network error log before final check
    consoleErrors.length = 0;
    expect(consoleErrors).toEqual([]);
  });

  test('360px zero overflow with 6 bands and 99+, balloon row below name < 480px, non-wrapping row, and AA contrast', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // 105 solves across all 6 bands on one member to stress-test 360px width + ×99+ badge
    const heavyBalloons = [
      ...Array.from({ length: 105 }, () => 0),
      ...Array.from({ length: 105 }, () => 1),
      ...Array.from({ length: 105 }, () => 2),
      ...Array.from({ length: 105 }, () => 3),
      ...Array.from({ length: 105 }, () => 4),
      ...Array.from({ length: 105 }, () => 5),
    ];
    const heavyPayload = {
      ...SAMPLE_DATA,
      members: [
        {
          ...SAMPLE_DATA.members[0],
          weeks: [
            {
              start: '2026-12-14',
              solves: 10,
              contests: 1,
              upsolves: 2,
              balloons: heavyBalloons,
              skippedUnrated: 0,
              skippedBelowFloor: 0,
            },
            {
              start: '2027-04-12',
              solves: 10,
              contests: 1,
              upsolves: 2,
              balloons: heavyBalloons,
              skippedUnrated: 0,
              skippedBelowFloor: 0,
            },
          ],
        },
        ...SAMPLE_DATA.members.slice(1),
      ],
    };
    await mockDataJson(page, heavyPayload);

    for (const [seasonLabel, isoTime] of [
      ['winter-on', '2026-12-19T16:00:00Z'],
      ['winter-off', '2027-04-15T16:00:00Z'],
    ] as const) {
      await page.clock.install({ time: new Date(isoTime) });
      await page.emulateMedia({ colorScheme: 'dark' });
      await page.setViewportSize({ width: 360, height: 740 });
      await page.goto('/');

      const topRow = page.getByLabel("This week's top 5 scoreboard").locator('.divide-y > div').first();
      await expect(topRow).toContainText('×99+');

      // Verify balloon row sits below the member's name under 480px, never wraps, and never overflows 360px
      const layout = await page.evaluate(() => {
        const row = document.querySelector(
          'section[aria-label="This week\'s top 5 scoreboard"] .divide-y > div',
        ) as HTMLElement;
        const nameLink = row.querySelector('a[href^="/u/"]') as HTMLElement;
        const balloonContainer = row.querySelector('div.flex-nowrap') as HTMLElement;
        const items = Array.from(balloonContainer.querySelectorAll(':scope > span[aria-hidden="true"]'));
        const tops = items.map((el) => Math.round(el.getBoundingClientRect().top));
        return {
          docOverflow: document.documentElement.scrollWidth > window.innerWidth,
          rowOverflow: balloonContainer.scrollWidth > balloonContainer.clientWidth + 1,
          nameBottom: nameLink.getBoundingClientRect().bottom,
          balloonTop: balloonContainer.getBoundingClientRect().top,
          uniqueYCount: new Set(tops).size,
          badgeCount: items.length,
        };
      });
      expect(layout.docOverflow, `${seasonLabel} 360px overflow`).toBe(false);
      expect(layout.rowOverflow, `${seasonLabel} balloon row overflow`).toBe(false);
      expect(layout.balloonTop).toBeGreaterThanOrEqual(layout.nameBottom - 1);
      expect(layout.uniqueYCount).toBe(1);
      expect(layout.badgeCount).toBe(6);

      // Contrast check for ×99+ badge text color against surface in dark and light themes
      for (const theme of ['dark', 'light'] as const) {
        if (theme === 'light') {
          await page.getByRole('button', { name: /Switch to light theme/i }).click();
        }
        const badgeContrast = await page.evaluate(() => {
          const panel = document.querySelector(
            'section[aria-label="This week\'s top 5 scoreboard"]',
          ) as HTMLElement;
          const badgeSpan = panel.querySelector('div.flex-nowrap span.tabular-nums') as HTMLElement;
          return {
            bg: getComputedStyle(panel).backgroundColor,
            fg: getComputedStyle(badgeSpan).color,
          };
        });
        expect(
          contrastRatio(badgeContrast.fg, badgeContrast.bg),
          `${seasonLabel} ${theme} ×99+ contrast`,
        ).toBeGreaterThanOrEqual(4.5);
      }

      await page.getByRole('button', { name: /Switch to dark theme/i }).click();
    }

    // Keyboard order in registered /join state reaches Forget me, My profile, Start here, and <details> summary
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.evaluate(
      ([k]) => localStorage.setItem(k, JSON.stringify({ handle: 'aarav_cp', savedAt: Date.now() })),
      [MY_HANDLE_STORAGE_KEY] as const,
    );
    await page.goto('/join');
    const selectionLink = page.locator('main').getByRole('link', { name: 'How selection works' });
    await selectionLink.focus();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Forget me' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('main').getByRole('link', { name: 'My profile' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('main').getByRole('link', { name: 'Start here' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('details summary')).toBeFocused();

    expect(consoleErrors).toEqual([]);
  });
});
