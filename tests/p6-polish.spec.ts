import { expect, test, type Page } from '@playwright/test';
import SEASON_CONFIG from '../config/season.json' with { type: 'json' };
import SAMPLE_DATA from './fixtures/data.sample.json' with { type: 'json' };

async function mockCohortData(page: Page) {
  await page.route('**/data.json', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(SAMPLE_DATA),
    });
  });
}

function relativeLuminance(hex: string): number {
  let clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3) {
    clean = clean
      .split('')
      .map((ch) => ch + ch)
      .join('');
  }
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const toLinear = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

test.describe('P6 polish, safety pages, a11y, and responsiveness', () => {
  test('Conduct, Privacy, and 404 pages render required copy and hide empty report links', async ({
    page,
  }) => {
    await page.goto('/conduct');
    await expect(page.getByRole('heading', { level: 1, name: 'Code of conduct' })).toBeVisible();
    await expect(page.locator('main')).toContainText('Be respectful:');
    await expect(page.locator('main')).toContainText('Protect privacy:');
    await expect(page.locator('main')).toContainText('No pressure to join:');
    await expect(page.locator('main')).toContainText('Report a concern:');
    const reportUrl = SEASON_CONFIG.forms?.report?.trim() ?? '';
    const concernLink = page.getByRole('link', { name: 'Report a concern' });
    const mistakeLink = page.getByRole('link', { name: 'Spot a mistake? Tell us' });
    if (reportUrl) {
      await expect(concernLink).toHaveAttribute('href', reportUrl);
      await expect(concernLink).toHaveAttribute('rel', 'noopener noreferrer');
      await expect(mistakeLink).toHaveAttribute('href', reportUrl);
      await expect(mistakeLink).toHaveAttribute('rel', 'noopener noreferrer');
    } else {
      await expect(concernLink).toHaveCount(0);
      await expect(mistakeLink).toHaveCount(0);
    }

    await page.goto('/privacy');
    await expect(page.getByRole('heading', { level: 1, name: 'Privacy' })).toBeVisible();
    await expect(page.locator('main')).toContainText(
      'Name, year, Codeforces handle, join date, Founding member badge (for early members), and practice statistics for members who answered yes to consent.',
    );
    await expect(page.locator('main')).toContainText(
      'Only name, year, handle and consent. Never phone or email.',
    );
    await expect(page.locator('main')).toContainText(
      'the next sync (which runs every 6 hours) removes you from the site.',
    );
    await expect(page.locator('main')).toContainText(
      'The code repository is public. Earlier copies of the published data may remain in its history after removal.',
    );
    if (reportUrl) {
      await expect(page.getByRole('link', { name: 'Report a concern' })).toHaveAttribute(
        'href',
        reportUrl,
      );
    } else {
      await expect(page.getByRole('link', { name: 'Report a concern' })).toHaveCount(0);
    }

    await page.goto('/does-not-exist');
    await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
    await expect(page.locator('#main-content').getByRole('link', { name: 'Return home' })).toBeVisible();
    await expect(page.locator('#main-content').getByRole('link', { name: 'Open the board' })).toBeVisible();
    await expect(page.locator('#main-content').getByRole('link', { name: 'ICPC Hub' })).toBeVisible();
  });

  test('Board shows plain error message on /data.json failure and recovers on Try again', async ({
    page,
  }) => {
    let failRequest = true;
    await page.route('**/data.json', async (route) => {
      if (failRequest) {
        await route.fulfill({ status: 500, body: 'Server Error' });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(SAMPLE_DATA),
      });
    });

    await page.goto('/board');
    const alert = page.getByRole('alert');
    await expect(alert).toBeVisible();
    await expect(alert).toContainText('Could not load the scoreboard. Try again in a minute.');

    failRequest = false;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.locator('#panel-week')).toContainText('Aarav Patel');
  });

  test('sets a distinct document.title on every route', async ({ page }) => {
    await mockCohortData(page);
    const routes: Array<[string, string]> = [
      ['/', 'Home · GECP ICPC Club'],
      ['/board', 'Scoreboard · GECP ICPC Club'],
      ['/u/aarav_cp', 'Aarav Patel · GECP ICPC Club'],
      ['/icpc', 'ICPC Hub · GECP ICPC Club'],
      ['/icpc/how-ranking-works', 'How ranking works · ICPC Hub · GECP ICPC Club'],
      ['/roadmap', 'Roadmap · GECP ICPC Club'],
      ['/contests', 'Weekly contests · GECP ICPC Club'],
      ['/squads', 'Squads · GECP ICPC Club'],
      ['/join', 'Join the cohort · GECP ICPC Club'],
      ['/selection', 'How selection works · GECP ICPC Club'],
      ['/trial-sprint', 'Trial sprint · GECP ICPC Club'],
      ['/conduct', 'Code of conduct · GECP ICPC Club'],
      ['/privacy', 'Privacy · GECP ICPC Club'],
      ['/missing-route', 'Page not found · GECP ICPC Club'],
    ];

    const seen = new Set<string>();
    for (const [path, expectedTitle] of routes) {
      await page.goto(path);
      await expect(page).toHaveTitle(expectedTitle);
      seen.add(expectedTitle);
    }
    expect(seen.size).toBe(routes.length);
  });

  test('meets WCAG AA contrast ratios in both dark and light themes', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/');

    const readThemeVars = async () =>
      page.evaluate(() => {
        const s = getComputedStyle(document.documentElement);
        const get = (name: string) => s.getPropertyValue(name).trim();
        return {
          theme: document.documentElement.getAttribute('data-theme'),
          bg: get('--bg'),
          surface: get('--surface'),
          text: get('--text'),
          muted: get('--muted'),
          btnBg: get('--btn-primary-bg'),
          btnText: get('--btn-primary-text'),
          btnHover: get('--btn-primary-hover'),
        };
      });

    const assertThemeContrast = (vars: Awaited<ReturnType<typeof readThemeVars>>) => {
      const normalPairs: Array<[string, string, string]> = [
        ['text on bg', vars.text, vars.bg],
        ['text on surface', vars.text, vars.surface],
        ['muted on bg', vars.muted, vars.bg],
        ['muted on surface', vars.muted, vars.surface],
        ['btn-primary text on bg', vars.btnText, vars.btnBg],
        ['btn-primary text on hover', vars.btnText, vars.btnHover],
      ];

      for (const [label, fg, bg] of normalPairs) {
        const ratio = contrastRatio(fg, bg);
        expect(ratio, `${vars.theme} ${label} (${fg} on ${bg})`).toBeGreaterThanOrEqual(4.5);
      }
      // Large text / headings (3:1 threshold)
      expect(contrastRatio(vars.text, vars.bg)).toBeGreaterThanOrEqual(3.0);
    };

    const darkVars = await readThemeVars();
    expect(darkVars.theme).toBe('dark');
    assertThemeContrast(darkVars);

    await page.getByRole('button', { name: /Switch to light theme/i }).click();
    const lightVars = await readThemeVars();
    expect(lightVars.theme).toBe('light');
    assertThemeContrast(lightVars);
  });

  test('supports logical keyboard focus order, reduced motion, and 360px zero horizontal scroll', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.install({ time: new Date('2026-12-19T16:00:00Z') });
    await mockCohortData(page);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    // Reduced motion clamps balloon animation duration
    const animDuration = await page
      .locator('svg.balloon-rise')
      .first()
      .evaluate((el) => Number.parseFloat(getComputedStyle(el).animationDuration));
    expect(animDuration).toBeLessThanOrEqual(0.001);

    // Logical focus order from top of page: Skip -> Brand -> Primary nav -> Theme toggle -> Main CTA
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'GECP ICPC Club' })).toBeFocused();

    for (const label of ['Home', 'Board', 'ICPC Hub', 'Roadmap', 'Squads']) {
      await page.keyboard.press('Tab');
      await expect(page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: label })).toBeFocused();
    }

    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: /Switch to/i })).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(page.locator('main').getByRole('link', { name: 'Join the cohort' })).toBeFocused();

    // 360px mobile pass: no horizontal overflow on any route
    await page.setViewportSize({ width: 360, height: 740 });
    const mobileRoutes = [
      '/',
      '/board',
      '/u/aarav_cp',
      '/icpc',
      '/roadmap',
      '/contests',
      '/squads',
      '/join',
      '/selection',
      '/trial-sprint',
      '/conduct',
      '/privacy',
      '/does-not-exist',
    ];
    for (const route of mobileRoutes) {
      await page.goto(route);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(overflow, `horizontal overflow at 360px on ${route}`).toBe(false);
    }
  });
});
