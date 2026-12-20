import { expect, test } from '@playwright/test';
import SEASON_CONFIG from '../config/season.json' with { type: 'json' };

const HUB_PAGES = [
  {
    slug: 'how-ranking-works',
    title: 'How ranking works',
    snippet: '20 minutes',
  },
  {
    slug: 'season-calendar',
    title: 'Season calendar',
    snippet: 'Reported in the 2026 season:',
  },
  {
    slug: 'eligibility',
    title: 'Eligibility',
    snippet: 'three students',
  },
  {
    slug: 'languages',
    title: 'Languages',
    snippet: 'Python 3',
  },
  {
    slug: 'prelim-day-checklist',
    title: 'Prelim day checklist',
    snippet: "Common practice reported by past participants. Confirm in the current year's rules.",
  },
  {
    slug: 'regional-sites-and-costs',
    title: 'Regional sites and costs',
    snippet: 'Rs 1,500',
  },
] as const;

test.describe('ICPC Hub pages', () => {
  test('renders all six pages with Checked on date, Official source pending badge, and no console errors', async ({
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

    await page.goto('/icpc');
    await expect(page.getByRole('heading', { level: 1, name: 'ICPC Hub' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'How ranking works' })).toBeVisible();
    const reportUrl = SEASON_CONFIG.forms?.report?.trim() ?? '';
    const reportLinks = page.getByRole('link', { name: 'Spot a mistake? Tell us' });
    if (reportUrl) {
      await expect(reportLinks).toHaveCount(1);
      await expect(reportLinks).toHaveAttribute('href', reportUrl);
      await expect(reportLinks).toHaveAttribute('rel', 'noopener noreferrer');
    } else {
      await expect(reportLinks).toHaveCount(0);
    }

    const hubNav = page.getByRole('navigation', { name: 'ICPC Hub pages' });
    for (const item of HUB_PAGES) {
      await hubNav.getByRole('link', { name: item.title }).click();
      await expect(page).toHaveURL(new RegExp(`/icpc/${item.slug}$`));
      const article = page.locator('article');
      await expect(article.getByRole('heading', { level: 2, name: item.title })).toBeVisible();
      await expect(article).toContainText('Checked on 2026-12-18');
      await expect(article).not.toContainText('Verified on');
      await expect(article.getByText('Official source pending')).toBeVisible();
      await expect(article).toContainText(item.snippet);
    }

    // Unknown slug renders clean fallback without errors.
    await page.goto('/icpc/unknown-topic');
    await expect(page.getByRole('heading', { level: 2, name: 'Topic not found' })).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('supports keyboard navigation and 390px mobile layout without overflow', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/icpc/regional-sites-and-costs');

    await expect(
      page.locator('article').getByRole('heading', { level: 2, name: 'Regional sites and costs' }),
    ).toBeVisible();
    await expect(page.locator('article')).toContainText('Reported in the 2026 season:');

    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflow).toBe(false);

    // Keyboard navigation from first link to second link in Hub nav.
    const hubNav = page.getByRole('navigation', { name: 'ICPC Hub pages' });
    await hubNav.getByRole('link', { name: 'How ranking works' }).focus();
    await page.keyboard.press('Tab');
    await expect(hubNav.getByRole('link', { name: 'Season calendar' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/icpc\/season-calendar$/);

    expect(consoleErrors).toEqual([]);
  });
});
