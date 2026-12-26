import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { RATED_PROBLEMSET_URL } from '../src/lib/links';
import {
  formatWelcomeHeading,
  HANDLE_EXPIRY_MS,
  MY_HANDLE_STORAGE_KEY,
  WELCOMED_PREFIX,
} from '../src/lib/onboarding';
import { isWhatsAppUrl } from '../src/lib/url';
import SAMPLE_DATA from './fixtures/data.sample.json' with { type: 'json' };

const START_MD_PATH = path.resolve(process.cwd(), 'content/start.md');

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

test.describe('P17 automatic onboarding', () => {
  test('content/start.md enforces < 20 words per sentence and WhatsApp URL validator rejects unsafe hosts', () => {
    const raw = fs.readFileSync(START_MD_PATH, 'utf-8').replace(/\r\n/g, '\n');
    const endFrontMatter = raw.indexOf('\n---\n', 4);
    expect(endFrontMatter).toBeGreaterThan(0);

    const body = raw.slice(endFrontMatter + 5);
    const proseLines = body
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

    expect(sentences.length).toBeGreaterThan(8);
    for (const sentence of sentences) {
      const words = sentence.split(/\s+/).filter(Boolean);
      expect(words.length, `Sentence has >= 20 words: "${sentence}"`).toBeLessThan(20);
    }

    // WhatsApp URL validation rules
    expect(isWhatsAppUrl('https://chat.whatsapp.com/InviteCode123')).toBe(true);
    expect(isWhatsAppUrl('https://whatsapp.com/channel/0029VaExample')).toBe(true);
    expect(isWhatsAppUrl('https://www.whatsapp.com/channel/0029VaExample')).toBe(true);
    expect(isWhatsAppUrl('')).toBe(false);
    expect(isWhatsAppUrl('http://chat.whatsapp.com/InviteCode123')).toBe(false);
    expect(isWhatsAppUrl('https://user:pass@chat.whatsapp.com/InviteCode123')).toBe(false);
    expect(isWhatsAppUrl('https://whatsapp.com/invite/123')).toBe(false);
    expect(isWhatsAppUrl('https://www.whatsapp.com/about')).toBe(false);
    expect(isWhatsAppUrl('https://evil-whatsapp.com/channel/123')).toBe(false);
    expect(isWhatsAppUrl('https://wa.me/919999999999')).toBe(false);

    // Welcome greeting word rules
    expect(formatWelcomeHeading('Aarav Patel')).toBe("You're in, Aarav!");
    expect(formatWelcomeHeading('AARAV Patel')).toBe("You're in, Aarav!");
    expect(formatWelcomeHeading('aarav_99')).toBe("You're in, aarav!");
    expect(formatWelcomeHeading('Supercalifragilisticexpialidocious')).toBe(
      "You're in, Supercalifragilistic!",
    );
    expect(formatWelcomeHeading('12345 ___')).toBe("You're in!");
  });

  test('/start renders all sections, hides WhatsApp when unconfigured, links cleanly, and StatusCheck works on /start', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await mockDataJson(page);
    await page.goto('/start');
    await expect(page).toHaveTitle('Start here · GECP ICPC Club');
    await expect(page.getByRole('heading', { level: 1, name: 'Start here' })).toBeVisible();

    await expect(page.locator('#you-re-in-now-what')).toBeVisible();
    await expect(page.locator('#not-on-the-board-yet')).toBeVisible();
    await expect(page.locator('#why-we-practise')).toBeVisible();
    await expect(page.locator('#honest-practice')).toBeVisible();
    await expect(page.locator('#stuck')).toBeVisible();
    // WhatsApp is empty in config/season.json -> zero mentions anywhere
    await expect(page.locator('body')).not.toContainText(/whatsapp/i);
    await expect(page.locator('#stay-in-the-loop')).toHaveCount(0);

    // Privacy page includes local browser memory notice
    await page.locator('footer').getByRole('link', { name: 'Privacy' }).click();
    await expect(page).toHaveURL(/\/privacy$/);
    await expect(page.locator('main')).toContainText(
      'If you check your status, your handle may be remembered in this browser. It is never sent anywhere.',
    );

    // Home hero & footer link to /start
    await page.goto('/');
    await page.locator('#main-content').getByRole('link', { name: 'New here? Start here' }).click();
    await expect(page).toHaveURL(/\/start$/);
    await page.goto('/board');
    await page.locator('footer').getByRole('link', { name: 'Start here' }).click();
    await expect(page).toHaveURL(/\/start$/);

    // Shared StatusCheck on /start triggers welcome dialog and remembers handle
    await page.getByLabel('Codeforces username').fill('priya_cf');
    await page.getByRole('button', { name: 'Check my status' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: "You're in, Priya!" })).toBeFocused();
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toBeHidden();

    expect(consoleErrors).toEqual([]);
  });

  test('welcome dialog opens once, closes on Escape with focus return, and skips unverified/unknown handles', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    const withUnverified = {
      ...SAMPLE_DATA,
      members: [
        ...SAMPLE_DATA.members,
        {
          ...SAMPLE_DATA.members[0],
          handle: 'unverified_bob',
          name: 'Bob Unverified',
          verified: false,
        },
      ],
    };
    await mockDataJson(page, withUnverified);
    await page.goto('/join');

    // Unknown and unverified handles must NEVER open dialog or store gecp-my-handle
    for (const handle of ['no_such_member', 'unverified_bob']) {
      await page.getByLabel('Codeforces username').fill(handle);
      await page.getByRole('button', { name: 'Check my status' }).click();
      await expect(page.getByText('We cannot see this handle yet.')).toBeVisible();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      expect(await page.evaluate((k) => localStorage.getItem(k), MY_HANDLE_STORAGE_KEY)).toBeNull();
    }

    // Verified handle opens modal dialog, focuses heading, closes on Escape and returns focus
    await page.getByLabel('Codeforces username').fill('aarav_cp');
    await page.getByRole('button', { name: 'Check my status' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const dialogHeading = dialog.getByRole('heading', { name: "You're in, Aarav!" });
    await expect(dialogHeading).toHaveAttribute('tabindex', '-1');
    await expect(dialogHeading).toBeFocused();
    await expect(dialog.getByRole('link', { name: 'Open my profile' })).toHaveAttribute(
      'href',
      '/u/aarav_cp',
    );
    await expect(dialog.getByRole('link', { name: 'Start here' })).toHaveAttribute('href', '/start');

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    const statusBox = page.locator('#step-check-status [aria-live="polite"]');
    await expect(statusBox).toBeFocused();
    await expect(statusBox.getByRole('link', { name: 'New here? Start here' })).toHaveAttribute(
      'href',
      '/start',
    );

    const welcomed = await page.evaluate((k) => localStorage.getItem(k), `${WELCOMED_PREFIX}aarav_cp`);
    expect(welcomed).toBe('1');

    // Reload and re-check (via Show registration steps) -> dialog does NOT open again
    await page.reload();
    await page.locator('details summary').click();
    await page.getByLabel('Codeforces username').fill('aarav_cp');
    await page.getByRole('button', { name: 'Check my status' }).click();
    await expect(page.getByText('You are on the board.')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Inline Forget clears gecp-my-handle
    await page.getByRole('button', { name: 'Forget.' }).click();
    expect(await page.evaluate((k) => localStorage.getItem(k), MY_HANDLE_STORAGE_KEY)).toBeNull();
    expect(consoleErrors).toEqual([]);
  });

  test('blocked localStorage falls back to inline welcome panel without errors', async ({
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

    await mockDataJson(page);
    await page.goto('/join');
    await page.getByLabel('Codeforces username').fill('aarav_cp');
    await page.getByRole('button', { name: 'Check my status' }).click();

    await expect(page.getByRole('dialog')).toHaveCount(0);
    const inlineWelcome = page.getByRole('region', { name: "You're in, Aarav!" });
    await expect(inlineWelcome).toBeVisible();
    await expect(inlineWelcome.getByRole('link', { name: 'Open my profile' })).toBeVisible();
    await inlineWelcome.getByRole('button', { name: 'Close' }).click();
    await expect(inlineWelcome).toHaveCount(0);
    await expect(page.locator('#step-check-status [aria-live="polite"]')).toBeFocused();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Home Your next steps card ticks accurately, handles 30-day expiry, preserves handle on failed/empty data, and clears stale handle', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await mockDataJson(page);

    // 1) zeel_zero: only On the board ticked; 3 unticked links point to rated problems & /contests
    await page.goto('/');
    await page.evaluate(
      ([k, h]) => localStorage.setItem(k, JSON.stringify({ handle: h, savedAt: Date.now() })),
      [MY_HANDLE_STORAGE_KEY, 'zeel_zero'] as const,
    );
    await page.reload();

    const card = page.getByLabel('Your next steps');
    await expect(card).toBeVisible();

    const sectionOrder = await page
      .locator('#main-content section[aria-label]')
      .evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
    const balloonsIdx = sectionOrder.indexOf('Get balloons');
    const nextStepsIdx = sectionOrder.indexOf('Your next steps');
    const top5Idx = sectionOrder.indexOf("This week's top 5 scoreboard");
    expect(nextStepsIdx).toBe(balloonsIdx + 1);
    expect(top5Idx).toBe(nextStepsIdx + 1);
    await expect(card).toContainText('Not you?');
    await expect(card.getByRole('listitem').nth(0)).toContainText('On the board (done)');
    await expect(card.getByRole('listitem').nth(1)).toContainText('First balloon (not done yet)');
    await expect(card.getByRole('listitem').nth(1).getByRole('link', { name: /rated problems/ })).toHaveAttribute(
      'href',
      RATED_PROBLEMSET_URL,
    );
    await expect(card.getByRole('listitem').nth(2)).toContainText('Played a contest (not done yet)');
    await expect(card.getByRole('listitem').nth(2).getByRole('link', { name: 'contests' })).toHaveAttribute(
      'href',
      '/contests',
    );
    await expect(card.getByRole('listitem').nth(3)).toContainText('First upsolve (not done yet)');

    // 2) rohan_shah: On the board + First balloon ticked
    await page.evaluate(
      ([k, h]) => localStorage.setItem(k, JSON.stringify({ handle: h, savedAt: Date.now() })),
      [MY_HANDLE_STORAGE_KEY, 'rohan_shah'] as const,
    );
    await page.reload();
    await expect(card.getByRole('listitem').nth(1)).toContainText('First balloon (done)');
    await expect(card.getByRole('listitem').nth(2)).toContainText('Played a contest (not done yet)');

    // 3) aarav_cp: all 4 ticked -> celebratory line replaces checklist
    await page.evaluate(
      ([k, h]) => localStorage.setItem(k, JSON.stringify({ handle: h, savedAt: Date.now() })),
      [MY_HANDLE_STORAGE_KEY, 'aarav_cp'] as const,
    );
    await page.reload();
    await expect(card).toContainText('You are on a roll. Keep practising every week.');
    await expect(card.getByRole('listitem')).toHaveCount(0);

    // 4) Forget me removes key and hides card
    await card.getByRole('button', { name: 'Forget me' }).click();
    await expect(page.getByLabel('Your next steps')).toHaveCount(0);
    expect(await page.evaluate((k) => localStorage.getItem(k), MY_HANDLE_STORAGE_KEY)).toBeNull();

    // 5) 30-day expiry ignores and clears key
    await page.evaluate(
      ([k, expired]) =>
        localStorage.setItem(k, JSON.stringify({ handle: 'aarav_cp', savedAt: expired })),
      [MY_HANDLE_STORAGE_KEY, Date.now() - HANDLE_EXPIRY_MS - 60_000] as const,
    );
    await page.reload();
    await expect(page.getByLabel('Your next steps')).toHaveCount(0);
    expect(await page.evaluate((k) => localStorage.getItem(k), MY_HANDLE_STORAGE_KEY)).toBeNull();

    // 6) Failed fetch or empty members list MUST NOT clear gecp-my-handle
    await page.evaluate(
      ([k]) => localStorage.setItem(k, JSON.stringify({ handle: 'aarav_cp', savedAt: Date.now() })),
      [MY_HANDLE_STORAGE_KEY] as const,
    );
    await mockDataJson(page, { ...SAMPLE_DATA, members: [] });
    await page.reload();
    expect(await page.evaluate((k) => localStorage.getItem(k), MY_HANDLE_STORAGE_KEY)).not.toBeNull();

    expect(consoleErrors).toEqual([]);

    // Intentional 500 response triggers one browser network resource log; key must still survive.
    await mockDataJson(page, {}, 500);
    await page.reload();
    await expect(page.getByText('Could not load the scoreboard.')).toBeVisible();
    expect(await page.evaluate((k) => localStorage.getItem(k), MY_HANDLE_STORAGE_KEY)).not.toBeNull();
    consoleErrors.length = 0;

    // 7) Loaded non-empty members list where handle is absent DOES clear gecp-my-handle silently
    await mockDataJson(page, {
      ...SAMPLE_DATA,
      members: SAMPLE_DATA.members.filter((m) => m.handle !== 'aarav_cp'),
    });
    await page.reload();
    await expect(page.getByText('Priya Shah').first()).toBeVisible();
    await expect
      .poll(() => page.evaluate((k) => localStorage.getItem(k), MY_HANDLE_STORAGE_KEY))
      .toBeNull();

    expect(consoleErrors).toEqual([]);
  });

  test('360px overflow, keyboard order, and AA contrast in both themes with and without winter decoration', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await mockDataJson(page);

    for (const [seasonLabel, isoTime] of [
      ['winter-on', '2026-12-23T10:00:00Z'],
      ['winter-off', '2027-04-15T10:00:00Z'],
    ] as const) {
      await page.clock.install({ time: new Date(isoTime) });
      await page.emulateMedia({ colorScheme: 'dark' });
      await page.setViewportSize({ width: 360, height: 740 });

      for (const route of ['/start', '/']) {
        await page.goto(route);
        if (route === '/') {
          await page.evaluate(
            ([k]) =>
              localStorage.setItem(k, JSON.stringify({ handle: 'zeel_zero', savedAt: Date.now() })),
            [MY_HANDLE_STORAGE_KEY] as const,
          );
          await page.reload();
          await expect(page.getByLabel('Your next steps')).toBeVisible();
        } else {
          await expect(page.locator('#main-content section').first()).toBeVisible();
        }

        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        );
        expect(overflow, `${seasonLabel} ${route} 360px overflow`).toBe(false);

        for (const theme of ['dark', 'light'] as const) {
          if (theme === 'light') {
            await page.getByRole('button', { name: /Switch to light theme/i }).click();
          }
          const vars = await page.evaluate((currentRoute) => {
            const selector =
              currentRoute === '/'
                ? 'section[aria-label="Your next steps"]'
                : '#you-re-in-now-what';
            const panel = document.querySelector(selector) as HTMLElement;
            const s = getComputedStyle(document.documentElement);
            return {
              surface: getComputedStyle(panel).backgroundColor,
              text: s.getPropertyValue('--text').trim(),
              muted: s.getPropertyValue('--muted').trim(),
            };
          }, route);
          expect(
            contrastRatio(vars.text, vars.surface),
            `${seasonLabel} ${route} ${theme} text`,
          ).toBeGreaterThanOrEqual(4.5);
          expect(
            contrastRatio(vars.muted, vars.surface),
            `${seasonLabel} ${route} ${theme} muted`,
          ).toBeGreaterThanOrEqual(4.5);
        }
        await page.getByRole('button', { name: /Switch to dark theme/i }).click();
      }
    }

    // Keyboard order through NextStepsCard
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await expect(page.getByLabel('Your next steps')).toBeVisible();
    const forgetBtn = page.getByLabel('Your next steps').getByRole('button', { name: 'Forget me' });
    await forgetBtn.focus();
    await expect(forgetBtn).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(
      page.getByLabel('Your next steps').getByRole('link', { name: /rated problems/ }),
    ).toBeFocused();

    expect(consoleErrors).toEqual([]);
  });
});
