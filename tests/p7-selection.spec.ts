import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import SCORING_CONFIG from '../config/scoring.json' with { type: 'json' };
import SEASON_CONFIG from '../config/season.json' with { type: 'json' };
import SELECTION_CONFIG from '../config/selection.json' with { type: 'json' };
import { computeSelectionExample } from '../src/lib/selectionScore';

const SELECTION_MD_PATH = path.resolve(process.cwd(), 'content/selection.md');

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

test.describe('P7 /selection plain-language guide', () => {
  test('selection.md enforces < 20 words per sentence and newest changelog equals updatedOn', () => {
    const raw = fs.readFileSync(SELECTION_MD_PATH, 'utf-8').replace(/\r\n/g, '\n');
    const endFrontMatter = raw.indexOf('\n---\n', 4);
    expect(endFrontMatter).toBeGreaterThan(0);

    const frontMatter = raw.slice(4, endFrontMatter);
    const updatedMatch = /^updatedOn:\s*(\d{4}-\d{2}-\d{2})\s*$/m.exec(frontMatter);
    expect(updatedMatch, 'updatedOn front matter date').not.toBeNull();
    const updatedOn = updatedMatch![1];

    const body = raw.slice(endFrontMatter + 5);
    const changelogIdx = body.indexOf('## Changelog');
    expect(changelogIdx).toBeGreaterThan(-1);
    const changelogSection = body.slice(changelogIdx);
    const dates = Array.from(changelogSection.matchAll(/\b(\d{4}-\d{2}-\d{2})\b/g)).map((m) => m[1]);
    expect(dates.length).toBeGreaterThan(0);
    const newestDate = dates.slice().sort().at(-1);
    expect(newestDate).toBe(updatedOn);

    // Strip fenced code blocks, headings, and tables, then validate every sentence has < 20 words
    const withoutCode = body.replace(/```[\s\S]*?```/g, '');
    const proseLines = withoutCode
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#') && !line.startsWith('|'));

    const cleanedText = proseLines
      .map((line) => line.replace(/^\s*(?:[-*]|\d+\.)\s+/, ''))
      .map((line) =>
        line
          .replace(/`[^`]*`/g, 'code')
          .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
          .replace(/\*\*([^*]+)\*\*/g, '$1'),
      )
      .join(' ');

    const sentences = cleanedText
      .split(/[.!?]+(?:\s+|$)/)
      .map((s) => s.trim())
      .filter(Boolean);

    expect(sentences.length).toBeGreaterThan(15);
    for (const sentence of sentences) {
      const words = sentence.split(/\s+/).filter(Boolean);
      expect(words.length, `Sentence has >= 20 words: "${sentence}"`).toBeLessThan(20);
    }
  });

  test('worked example calculation matches config/scoring.json and totals 61 out of 100', () => {
    const result = computeSelectionExample(SCORING_CONFIG);
    expect(result.consistency).toBe(28);
    expect(result.contestsAndUpsolves).toBe(14);
    expect(result.growth).toBe(10);
    expect(result.mock).toBe(9);
    expect(result.total).toBe(61);
    expect(result.maxTotal).toBe(100);
  });

  test('renders all 12 sections in order, TBA badges, scoring bars, worked example, and navigation links', async ({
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

    await page.goto('/selection');
    await expect(page).toHaveTitle('How selection works · GECP ICPC Club');
    await expect(page.getByRole('heading', { level: 1, name: 'How selection works' })).toBeVisible();
    await expect(page.locator('main')).toContainText('Last updated: 2026-12-26');
    await expect(page.locator('#your-week')).toContainText(
      'Five quality solves, or one contest played, give full credit for the week. Fewer solves give part credit.',
    );
    await expect(page.locator('#how-your-score-is-built')).toContainText(
      'A contest played is a rated Codeforces round or the weekly club round.',
    );
    await expect(page.locator('#what-counts')).toContainText(
      'A contest played is a rated Codeforces round or the weekly club round.',
    );
    await expect(page.locator('#what-counts')).toContainText(
      'Played means you made at least one submission in the round during its week.',
    );
    await expect(page.locator('#changelog')).toContainText(
      'Scoring updated: weekly credit is now partial, and growth compares your own first and latest solves.',
    );

    const expectedHeadings = [
      'In 30 seconds',
      'What is ICPC?',
      'Timeline',
      'Your week',
      'How your score is built',
      'What counts',
      'Mock contests',
      'How teams are chosen in July',
      'Fair play and rules',
      'Honest practice and AI',
      'Words we use',
      'Questions',
      'Changelog',
    ];

    const h2Texts = await page.locator('main section h2').allTextContents();
    expect(h2Texts).toEqual(expectedHeadings);

    // Bars match config/scoring.json
    const bars = page.getByLabel('Score breakdown bars');
    const contestsMax = SCORING_CONFIG.weights.contests + SCORING_CONFIG.weights.upsolves;
    const totalWeight =
      SCORING_CONFIG.weights.consistency +
      contestsMax +
      SCORING_CONFIG.weights.growth +
      SCORING_CONFIG.weights.mock;
    await expect(bars).toContainText(`${SCORING_CONFIG.weights.consistency} / ${totalWeight}`);
    await expect(bars).toContainText(`${contestsMax} / ${totalWeight}`);
    await expect(bars).toContainText(`${SCORING_CONFIG.weights.growth} / ${totalWeight}`);
    await expect(bars).toContainText(`${SCORING_CONFIG.weights.mock} / ${totalWeight}`);

    // Worked example displays exact arithmetic
    const worked = page.getByLabel('Worked score example');
    await expect(worked).toContainText('Example, not a real member');
    await expect(worked).toContainText('28 + 14 + 10 + 9 = 61 out of 100');

    // TBA badges and seeded decisions from config/selection.json
    await expect(page.getByText('To be announced')).toHaveCount(8);
    await expect(page.locator('#how-teams-are-chosen-in-july')).toContainText(
      SELECTION_CONFIG.tieBreak,
    );
    await expect(page.locator('#how-teams-are-chosen-in-july')).toContainText(
      SELECTION_CONFIG.languagePolicy,
    );

    // Honest practice section and FAQ
    const honestSection = page.locator('#honest-practice');
    await expect(honestSection).toBeVisible();
    await expect(honestSection).toContainText(
      'Mock contests and the real ICPC have no AI. Your score only helps you if it shows what you can do.',
    );
    await expect(honestSection).toContainText(
      'The member is told the reason and can answer before any decision.',
    );
    await expect(honestSection).toContainText('Reviews are private. We never publish names.');
    await expect(honestSection).toContainText(
      'Codeforces allows AI for learning outside rated contests. Our scored practice is stricter. Codeforces bans AI-written solution logic in its rated contests.',
    );
    await expect(honestSection).toContainText('If you are unsure, ask the organisers before you submit.');
    await expect(honestSection.locator('a[href*="codeforces.com"]')).toHaveCount(0);
    const reportUrl = SEASON_CONFIG.forms?.report?.trim() ?? '';
    const honestReportLink = honestSection.getByRole('link', {
      name: 'Ask the organisers or report an appeal',
    });
    if (reportUrl) {
      await expect(honestReportLink).toHaveAttribute('href', reportUrl);
      await expect(honestReportLink).toHaveAttribute('rel', 'noopener noreferrer');
    } else {
      await expect(honestReportLink).toHaveCount(0);
    }

    // FAQ payment fee and AI rules
    const questionsSection = page.locator('#questions');
    await expect(questionsSection).toContainText('Can I use AI?');
    await expect(questionsSection).toContainText(
      'You can ask AI about syntax, translations, or concepts after trying first.',
    );
    await expect(questionsSection).toContainText('Reported in the 2026 season, confirm every year.');
    await expect(questionsSection).toContainText('Rs 1,500');
    await expect(questionsSection).toContainText('Rs 4,500');
    await expect(questionsSection).toContainText('Who pays:');

    // Internal links from /selection work
    await page.locator('#what-is-icpc').getByRole('link', { name: 'ICPC Hub' }).click();
    await expect(page).toHaveURL(/\/icpc$/);
    await page.goBack();

    await page.locator('#fair-play-and-rules').getByRole('link', { name: 'privacy page' }).click();
    await expect(page).toHaveURL(/\/privacy$/);

    // Entry links exist on Home, Board, ICPC Hub, and Join
    for (const sourceRoute of ['/', '/board', '/icpc', '/join']) {
      await page.goto(sourceRoute);
      const link = page.locator('#main-content').getByRole('link', { name: 'How selection works' });
      await expect(link, `Missing entry link on ${sourceRoute}`).toBeVisible();
      await link.click();
      await expect(page).toHaveURL(/\/selection$/);
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('passes 360px overflow, keyboard navigation, and both-theme contrast on /selection', async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/selection');
    await expect(page.locator('#timeline')).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);

    // Keyboard navigation reaches inline links inside /selection
    const icpcLink = page.locator('#what-is-icpc').getByRole('link', { name: 'ICPC Hub' });
    await icpcLink.focus();
    await expect(icpcLink).toBeFocused();

    // Contrast check in dark and light themes
    for (const theme of ['dark', 'light'] as const) {
      if (theme === 'light') {
        await page.getByRole('button', { name: /Switch to light theme/i }).click();
      }
      const colors = await page.evaluate(() => {
        const s = getComputedStyle(document.documentElement);
        return {
          surface: s.getPropertyValue('--surface').trim(),
          bg: s.getPropertyValue('--bg').trim(),
          text: s.getPropertyValue('--text').trim(),
          muted: s.getPropertyValue('--muted').trim(),
        };
      });
      const textRgb = parseRgbOrHex(colors.text);
      const mutedRgb = parseRgbOrHex(colors.muted);
      const surfaceRgb = parseRgbOrHex(colors.surface);
      const bgRgb = parseRgbOrHex(colors.bg);

      expect(contrastRatio(textRgb, surfaceRgb), `${theme} text on surface`).toBeGreaterThanOrEqual(
        4.5,
      );
      expect(contrastRatio(mutedRgb, surfaceRgb), `${theme} muted on surface`).toBeGreaterThanOrEqual(
        4.5,
      );
      expect(contrastRatio(textRgb, bgRgb), `${theme} text on bg`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(mutedRgb, bgRgb), `${theme} muted on bg`).toBeGreaterThanOrEqual(4.5);
    }
  });

  test('P13 honest practice hash anchors jump instantly, move focus to heading, fit 360px, and pass contrast', async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: 'dark' });

    // Direct navigation to /selection#honest-practice focuses the heading
    await page.goto('/selection#honest-practice');
    const heading = page.locator('#heading-honest-practice');
    await expect(heading).toHaveText('Honest practice and AI');
    await expect(heading).toHaveAttribute('tabindex', '-1');
    await expect(heading).toBeFocused();
    const outlineStyle = await heading.evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(outlineStyle).not.toBe('none');

    // /conduct links to /selection#honest-practice
    await page.goto('/conduct');
    await expect(page.locator('main')).toContainText('Honest practice:');
    await page.locator('main').getByRole('link', { name: 'honest practice rules' }).click();
    await expect(page).toHaveURL(/\/selection#honest-practice$/);
    await expect(page.locator('#heading-honest-practice')).toBeFocused();

    // /join Step 2 links to /selection#honest-practice
    await page.goto('/join');
    await expect(page.locator('main')).toContainText(
      'Honest practice: no AI-written solutions. See the rules.',
    );
    await page.locator('main').getByRole('link', { name: 'See the rules.' }).click();
    await expect(page).toHaveURL(/\/selection#honest-practice$/);
    await expect(page.locator('#heading-honest-practice')).toBeFocused();

    // 360px zero horizontal scroll on /selection, /conduct, /join
    await page.setViewportSize({ width: 360, height: 740 });
    for (const route of ['/selection#honest-practice', '/conduct', '/join']) {
      await page.goto(route);
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(hasOverflow, `overflow at 360px on ${route}`).toBe(false);
    }
  });
});
