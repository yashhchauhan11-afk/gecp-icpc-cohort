import { expect, test, type Page } from '@playwright/test';
import { RATED_PROBLEMSET_URL } from '../src/lib/links';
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

async function mockSampleData(page: Page) {
  await page.route('**/data.json', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(SAMPLE_DATA),
    });
  });
}

test.describe('P16 Get balloons panel on Home', () => {
  test('renders directly after contest box and before top 5 with exact copy, attributes, and /selection link', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.clock.install({ time: new Date('2026-12-22T10:00:00Z') });
    await mockSampleData(page);
    await page.goto('/');

    const panel = page.getByLabel('Get balloons');
    await expect(panel).toBeVisible();

    // Verify exact DOM section order: Next weekly contest -> Get balloons -> This week's top 5
    const sectionOrder = await page
      .locator('#main-content section[aria-label]')
      .evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
    const contestIdx = sectionOrder.indexOf('Next weekly contest');
    const balloonsIdx = sectionOrder.indexOf('Get balloons');
    const top5Idx = sectionOrder.indexOf("This week's top 5 scoreboard");
    expect(contestIdx).toBeGreaterThan(-1);
    expect(balloonsIdx).toBe(contestIdx + 1);
    expect(top5Idx).toBe(balloonsIdx + 1);

    // Verify 6 static balloons with no animation
    const balloonsRow = panel.locator('[aria-hidden="true"] svg');
    await expect(balloonsRow).toHaveCount(6);
    const animName = await balloonsRow.first().evaluate((el) => getComputedStyle(el).animationName);
    expect(animName).toBe('none');

    // Verify heading, exact body and tip strings, and small line
    await expect(
      panel.getByRole('heading', { level: 2, name: 'Solve like crazy. Pop balloons.' }),
    ).toBeVisible();
    await expect(panel.locator('p').nth(0)).toHaveText(
      'Every rated problem you solve pops a balloon on the board. Start with the 800 to 1000 band. Your balloon appears after the next update, which runs every 6 hours.',
    );
    await expect(panel.locator('p').nth(1)).toHaveText(
      'Only problems with a number in the Difficulty column count. Up to 10 problems a week count.',
    );
    await expect(panel.locator('p').nth(2)).toContainText(
      'Already rated? Easier problems stop counting as you improve.',
    );

    // Verify CTA link attributes and visually hidden new-tab label
    const cta = panel.getByRole('link', { name: /Solve rated problems/i });
    await expect(cta).toHaveAttribute('href', RATED_PROBLEMSET_URL);
    await expect(cta).toHaveAttribute('target', '_blank');
    await expect(cta).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(cta.locator('.sr-only')).toHaveText(' (opens in a new tab)');

    // Verify /selection#what-counts link navigates and focuses heading
    const seeCountsLink = panel.getByRole('link', { name: 'See what counts' });
    await expect(seeCountsLink).toHaveAttribute('href', '/selection#what-counts');
    await seeCountsLink.click();
    await expect(page).toHaveURL(/\/selection#what-counts$/);
    await expect(page.locator('#heading-what-counts')).toBeFocused();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Hide this tip persists across reload and footer Show balloon tip restores it', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await mockSampleData(page);
    await page.goto('/');

    const panel = page.getByLabel('Get balloons');
    await expect(panel).toBeVisible();
    await expect(page.locator('footer').getByRole('button', { name: 'Show balloon tip' })).toHaveCount(0);

    // Hide and verify footer restore button appears
    await panel.getByRole('button', { name: 'Hide this tip' }).click();
    await expect(panel).toHaveCount(0);
    const restoreBtn = page.locator('footer').getByRole('button', { name: 'Show balloon tip' });
    await expect(restoreBtn).toBeVisible();

    // Persists across reload
    await page.reload();
    await expect(page.getByLabel('Get balloons')).toHaveCount(0);
    await expect(page.locator('footer').getByRole('button', { name: 'Show balloon tip' })).toBeVisible();

    // Clicking Show balloon tip restores panel and persists across reload
    await page.locator('footer').getByRole('button', { name: 'Show balloon tip' }).click();
    await expect(page.getByLabel('Get balloons')).toBeVisible();
    await expect(page.locator('footer').getByRole('button', { name: 'Show balloon tip' })).toHaveCount(0);

    await page.reload();
    await expect(page.getByLabel('Get balloons')).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });

  test('keeps Get balloons panel visible and error-free when localStorage is blocked', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        get() {
          throw new DOMException('Storage blocked', 'SecurityError');
        },
      });
    });

    await mockSampleData(page);
    await page.goto('/');

    const panel = page.getByLabel('Get balloons');
    await expect(panel).toBeVisible();

    // Clicking Hide this tip does not throw; on reload, panel stays visible
    await panel.getByRole('button', { name: 'Hide this tip' }).click();
    await page.reload();
    await expect(page.getByLabel('Get balloons')).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('fits 360px cleanly, follows keyboard order, and meets WCAG AA contrast in both themes with and without winter decoration', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await mockSampleData(page);

    // Check contrast with and without winter decoration, in dark and light themes
    for (const [seasonLabel, isoTime] of [
      ['winter-on', '2026-12-22T10:00:00Z'],
      ['winter-off', '2027-04-15T10:00:00Z'],
    ] as const) {
      await page.clock.install({ time: new Date(isoTime) });
      await page.emulateMedia({ colorScheme: 'dark' });
      await page.setViewportSize({ width: 360, height: 740 });
      await page.goto('/');

      const panel = page.getByLabel('Get balloons');
      await expect(panel).toBeVisible();

      if (seasonLabel === 'winter-on') {
        expect(await page.evaluate(() => document.documentElement.dataset.season)).toBe('winter');
      } else {
        expect(await page.evaluate(() => document.documentElement.dataset.season)).toBeUndefined();
      }

      // 360px zero horizontal scroll and full-width primary CTA
      const layoutMetrics = await page.evaluate(() => {
        const panelEl = document.querySelector('section[aria-label="Get balloons"]') as HTMLElement;
        const ctaEl = panelEl.querySelector('a.btn-primary') as HTMLElement;
        const style = getComputedStyle(panelEl);
        const paddingLeft = parseFloat(style.paddingLeft);
        const paddingRight = parseFloat(style.paddingRight);
        const borderLeft = parseFloat(style.borderLeftWidth);
        const borderRight = parseFloat(style.borderRightWidth);
        const innerWidth =
          panelEl.getBoundingClientRect().width - paddingLeft - paddingRight - borderLeft - borderRight;
        return {
          overflow: document.documentElement.scrollWidth > window.innerWidth,
          ctaWidth: ctaEl.getBoundingClientRect().width,
          panelInnerWidth: innerWidth,
        };
      });
      expect(layoutMetrics.overflow, `${seasonLabel} 360px overflow`).toBe(false);
      expect(layoutMetrics.ctaWidth).toBeGreaterThanOrEqual(layoutMetrics.panelInnerWidth - 2);

      // Both-theme AA contrast check on GetBalloonsPanel surface, text, muted text, link, and CTA
      for (const theme of ['dark', 'light'] as const) {
        if (theme === 'light') {
          await page.getByRole('button', { name: /Switch to light theme/i }).click();
        }
        const computed = await page.evaluate(() => {
          const panelEl = document.querySelector('section[aria-label="Get balloons"]')!;
          const h2 = panelEl.querySelector('h2')!;
          const ps = panelEl.querySelectorAll('p');
          const hideBtn = panelEl.querySelector('button')!;
          const seeLink = panelEl.querySelector('p a')!;
          const cta = panelEl.querySelector('a.btn-primary')!;
          return {
            panelBg: getComputedStyle(panelEl).backgroundColor,
            h2Color: getComputedStyle(h2).color,
            bodyColor: getComputedStyle(ps[0]).color,
            tipColor: getComputedStyle(ps[1]).color,
            hideColor: getComputedStyle(hideBtn).color,
            linkColor: getComputedStyle(seeLink).color,
            ctaBg: getComputedStyle(cta).backgroundColor,
            ctaColor: getComputedStyle(cta).color,
          };
        });
        expect(
          contrastRatio(computed.h2Color, computed.panelBg),
          `${seasonLabel} ${theme} heading`,
        ).toBeGreaterThanOrEqual(3.0);
        expect(
          contrastRatio(computed.bodyColor, computed.panelBg),
          `${seasonLabel} ${theme} body`,
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          contrastRatio(computed.tipColor, computed.panelBg),
          `${seasonLabel} ${theme} tip`,
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          contrastRatio(computed.hideColor, computed.panelBg),
          `${seasonLabel} ${theme} hide button`,
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          contrastRatio(computed.linkColor, computed.panelBg),
          `${seasonLabel} ${theme} link`,
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          contrastRatio(computed.ctaColor, computed.ctaBg),
          `${seasonLabel} ${theme} CTA`,
        ).toBeGreaterThanOrEqual(4.5);
      }

      // Reset to dark theme before next iteration or keyboard check
      await page.getByRole('button', { name: /Switch to dark theme/i }).click();
    }

    // Verify logical keyboard focus order from Next weekly contest through GetBalloonsPanel to Top 5
    await page.setViewportSize({ width: 1280, height: 800 });
    const contestAction = page
      .getByLabel('Next weekly contest')
      .locator('a, button')
      .last();
    await contestAction.focus();
    await expect(contestAction).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Get balloons').getByRole('button', { name: 'Hide this tip' })).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Get balloons').getByRole('link', { name: 'See what counts' })).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Get balloons').getByRole('link', { name: /Solve rated problems/i })).toBeFocused();

    await page.keyboard.press('Tab');
    const inTop5 = await page.evaluate(() => {
      const top5 = document.querySelector('section[aria-label="This week\'s top 5 scoreboard"]');
      return Boolean(top5 && top5.contains(document.activeElement));
    });
    expect(inTop5).toBe(true);

    expect(consoleErrors).toEqual([]);
  });
});
