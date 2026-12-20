import { expect, test, type Page } from '@playwright/test';
import SAMPLE_DATA from './fixtures/data.sample.json' with { type: 'json' };

async function mockDataJson(page: Page) {
  await page.route('**/data.json', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(SAMPLE_DATA),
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

function blendOver(
  fg: [number, number, number],
  bg: [number, number, number],
  alpha: number,
): [number, number, number] {
  return [
    fg[0] * alpha + bg[0] * (1 - alpha),
    fg[1] * alpha + bg[1] * (1 - alpha),
    fg[2] * alpha + bg[2] * (1 - alpha),
  ];
}

test.describe('P8 seasonal winter theme', () => {
  test('applies data-season="winter" strictly within fixed UTC+5:30 range', async ({ page }) => {
    await mockDataJson(page);

    // 2026-12-01 00:00 IST = 2026-11-30 18:30 UTC (inside range)
    await page.clock.install({ time: new Date('2026-11-30T18:30:00Z') });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-season', 'winter');
    const garland = page.locator('.winter-garland');
    await expect(garland).toBeVisible();
    await expect(garland).toHaveAttribute('aria-hidden', 'true');
    const garlandBox = await garland.boundingBox();
    expect(garlandBox?.height).toBeGreaterThanOrEqual(16);
    expect(garlandBox?.height).toBeLessThanOrEqual(19);
    await expect(page.getByRole('button', { name: 'Hide winter decorations' })).toBeVisible();

    // Verify default scroll attachment and encoded SVG color (# as %23)
    const htmlStyles = await page.evaluate(() => {
      const s = getComputedStyle(document.documentElement);
      return {
        bgImage: s.backgroundImage,
        bgAttachment: s.backgroundAttachment,
        animationName: s.animationName,
      };
    });
    expect(htmlStyles.bgImage).toContain('data:image/svg+xml');
    expect(htmlStyles.bgImage).toContain('%23');
    expect(htmlStyles.bgAttachment).toBe('scroll');
    expect(htmlStyles.animationName).toBe('none');
  });

  test('omits data-season outside the winter date range in IST', async ({ page }) => {
    await mockDataJson(page);

    // 2026-11-30 23:59 IST = 2026-11-30 18:29 UTC (before start)
    await page.clock.install({ time: new Date('2026-11-30T18:29:00Z') });
    await page.goto('/');
    await expect(page.locator('html')).not.toHaveAttribute('data-season', 'winter');
    await expect(page.locator('.winter-garland')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /winter decorations/i })).toHaveCount(0);

    // 2027-03-01 00:00 IST = 2027-02-28 18:30 UTC (after end)
    await page.clock.setFixedTime(new Date('2027-02-28T18:30:00Z'));
    await page.reload();
    await expect(page.locator('html')).not.toHaveAttribute('data-season', 'winter');
    await expect(page.locator('.winter-garland')).toHaveCount(0);
  });

  test('footer toggle persists across reload and degrades cleanly when storage is blocked', async ({
    page,
  }) => {
    await mockDataJson(page);
    await page.clock.install({ time: new Date('2026-12-20T15:00:00Z') });

    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-season', 'winter');

    await page.getByRole('button', { name: 'Hide winter decorations' }).click();
    await expect(page.locator('html')).not.toHaveAttribute('data-season', 'winter');
    await expect(page.locator('.winter-garland')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Show winter decorations' })).toBeVisible();

    await page.reload();
    await expect(page.locator('html')).not.toHaveAttribute('data-season', 'winter');
    await expect(page.getByRole('button', { name: 'Show winter decorations' })).toBeVisible();

    await page.getByRole('button', { name: 'Show winter decorations' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-season', 'winter');

    // Verify site still functions when localStorage throws
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        get() {
          throw new Error('SecurityError: storage blocked');
        },
      });
    });
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/board');
    await expect(page.locator('html')).toHaveAttribute('data-season', 'winter');
    await page.getByRole('button', { name: 'Hide winter decorations' }).click();
    await expect(page.locator('html')).not.toHaveAttribute('data-season', 'winter');
    expect(errors).toEqual([]);
  });

  test('meets flake blend <= 1.35:1 and body/h1/muted contrast >= 4.5:1 over blended bg in both themes', async ({
    page,
  }) => {
    await mockDataJson(page);
    await page.clock.install({ time: new Date('2026-12-20T15:00:00Z') });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-season', 'winter');

    const measureContrast = async () =>
      page.evaluate(() => {
        const root = document.documentElement;
        const s = getComputedStyle(root);
        const h1 = document.querySelector('h1');
        const desc = document.querySelector('header p, main section header p');
        return {
          theme: root.getAttribute('data-theme'),
          bg: s.getPropertyValue('--bg').trim(),
          text: s.getPropertyValue('--text').trim(),
          muted: s.getPropertyValue('--muted').trim(),
          flakeColor: s.getPropertyValue('--winter-flake-color').trim(),
          flakeOpacity: Number.parseFloat(s.getPropertyValue('--winter-flake-opacity').trim()),
          h1Color: h1 ? getComputedStyle(h1).color : s.getPropertyValue('--text').trim(),
          descColor: desc ? getComputedStyle(desc).color : s.getPropertyValue('--muted').trim(),
        };
      });

    for (const expectedTheme of ['dark', 'light'] as const) {
      if (expectedTheme === 'light') {
        await page.getByRole('button', { name: /Switch to light theme/i }).click();
      }
      const vals = await measureContrast();
      expect(vals.theme).toBe(expectedTheme);

      const bgRgb = parseRgbOrHex(vals.bg);
      const flakeRgb = parseRgbOrHex(vals.flakeColor);
      const blendedBg = blendOver(flakeRgb, bgRgb, vals.flakeOpacity);
      const textRgb = parseRgbOrHex(vals.text);
      const mutedRgb = parseRgbOrHex(vals.muted);
      const h1Rgb = parseRgbOrHex(vals.h1Color);
      const descRgb = parseRgbOrHex(vals.descColor);

      const flakeContrast = contrastRatio(blendedBg, bgRgb);
      expect(flakeContrast, `${expectedTheme} blended flake vs bg`).toBeLessThanOrEqual(1.35);

      expect(contrastRatio(textRgb, bgRgb), `${expectedTheme} text vs bg`).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(textRgb, blendedBg),
        `${expectedTheme} text vs blended bg`,
      ).toBeGreaterThanOrEqual(4.5);

      expect(contrastRatio(h1Rgb, bgRgb), `${expectedTheme} h1 vs bg`).toBeGreaterThanOrEqual(3.0);
      expect(
        contrastRatio(h1Rgb, blendedBg),
        `${expectedTheme} h1 vs blended bg`,
      ).toBeGreaterThanOrEqual(3.0);

      expect(contrastRatio(mutedRgb, bgRgb), `${expectedTheme} muted vs bg`).toBeGreaterThanOrEqual(
        4.5,
      );
      expect(
        contrastRatio(mutedRgb, blendedBg),
        `${expectedTheme} muted vs blended bg`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(descRgb, blendedBg),
        `${expectedTheme} description vs blended bg`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  test('causes zero horizontal scroll at 360px across all routes and zero console errors', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await mockDataJson(page);
    await page.clock.install({ time: new Date('2026-12-20T15:00:00Z') });
    await page.setViewportSize({ width: 360, height: 740 });

    const routes = [
      '/',
      '/board',
      '/u/aarav_cp',
      '/icpc',
      '/roadmap',
      '/contests',
      '/squads',
      '/join',
      '/trial-sprint',
      '/conduct',
      '/privacy',
      '/does-not-exist',
    ];

    for (const route of routes) {
      await page.goto(route);
      await expect(page.locator('html')).toHaveAttribute('data-season', 'winter');
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(hasOverflow, `horizontal overflow at 360px on ${route}`).toBe(false);
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
