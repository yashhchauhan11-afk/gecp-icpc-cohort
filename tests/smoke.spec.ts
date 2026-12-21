import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const ROUTES = [
  { path: '/', heading: 'GECP ICPC practice room' },
  { path: '/board', heading: 'Scoreboard' },
  { path: '/u/tourist', heading: 'Member: tourist' },
  { path: '/icpc', heading: 'ICPC Hub' },
  { path: '/roadmap', heading: 'Roadmap' },
  { path: '/contests', heading: 'Weekly contests' },
  { path: '/squads', heading: 'Squads' },
  { path: '/join', heading: 'Join the cohort' },
  { path: '/selection', heading: 'How selection works' },
  { path: '/trial-sprint', heading: 'Trial sprint' },
  { path: '/conduct', heading: 'Code of conduct' },
  { path: '/privacy', heading: 'Privacy' },
  { path: '/does-not-exist', heading: 'Page not found' },
] as const;

test.describe('Portal routes smoke tests', () => {
  for (const route of ROUTES) {
    test(`loads ${route.path} with no console or page errors`, async ({ page }) => {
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

      await page.goto(route.path);
      await expect(page.getByText('MADE BY YASH CHAUHAN')).toBeVisible();
      await expect(page.getByText('Student-run club. Not an official GTU website.')).toBeVisible();
      await expect(page.getByRole('heading', { level: 1, name: route.heading })).toBeVisible();

      expect(consoleErrors, `Console errors on ${route.path}`).toEqual([]);
      expect(pageErrors, `Page errors on ${route.path}`).toEqual([]);
    });
  }

  test('supports prefers-color-scheme, manual theme toggle, and 390px mobile layout', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    await page.emulateMedia({ colorScheme: 'dark' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByRole('navigation', { name: 'Mobile navigation' })).toBeVisible();

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);

    await page.getByRole('button', { name: /Switch to light theme/i }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    expect(consoleErrors).toEqual([]);
  });

  test('built dist/index.html uses https://icpc.gecp-gtu.workers.dev and old URL is gone', () => {
    const root = process.cwd();
    const indexHtml = fs.readFileSync(path.join(root, 'dist', 'index.html'), 'utf-8');
    expect(indexHtml).toContain(
      '<meta property="og:url" content="https://icpc.gecp-gtu.workers.dev/" />',
    );
    expect(indexHtml).toContain(
      '<meta property="og:image" content="https://icpc.gecp-gtu.workers.dev/og-preview.png" />',
    );

    const targets = ['dist', 'src', 'config', 'content', 'README.md'];
    const walk = (targetPath: string): string[] => {
      if (!fs.existsSync(targetPath)) return [];
      const stat = fs.statSync(targetPath);
      if (stat.isFile()) return [targetPath];
      return fs.readdirSync(targetPath).flatMap((entry) => walk(path.join(targetPath, entry)));
    };
    const textExts = new Set(['.html', '.js', '.css', '.ts', '.tsx', '.json', '.md', '.svg', '.txt']);
    for (const rel of targets) {
      for (const file of walk(path.join(root, rel))) {
        if (!textExts.has(path.extname(file).toLowerCase())) continue;
        const body = fs.readFileSync(file, 'utf-8');
        expect(body, `Old URL found in ${file}`).not.toContain('cp.yashh7.workers.dev');
      }
    }
  });
});
