import { expect, test, type Page } from '@playwright/test';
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

function contrastRatio(rgbA: [number, number, number], rgbB: [number, number, number]): number {
  const l1 = relativeLuminance(rgbA);
  const l2 = relativeLuminance(rgbB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

async function mockDataJson(page: Page, payload: unknown = SAMPLE_DATA) {
  await page.route('**/data.json', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(payload),
    });
  });
}

test.describe('Join, Squads, and Trial Sprint flows', () => {
  test('Join page shows four steps, prominent Step 1 account card, skip link focus, status checks, and a11y', async ({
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
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/join');

    await expect(page.getByRole('heading', { level: 1, name: 'Join the cohort' })).toBeVisible();
    await expect(page.getByText('Follow four steps', { exact: false })).toBeVisible();

    // Step 1 card copy, amber border, register CTA, and tips
    const step1Card = page.locator('#step-create-account');
    await expect(
      step1Card.getByRole('heading', { level: 2, name: 'No Codeforces account yet? Start here.' }),
    ).toBeVisible();
    await expect(step1Card).toContainText(
      '1. Create your Codeforces account (skip if you already have one)',
    );
    await expect(step1Card).toContainText(
      'Codeforces is where our practice problems and contests live. Your solved problems are counted from your Codeforces account, so you need one first.',
    );
    await expect(step1Card).toContainText('Pick a username you are happy to show publicly.');
    await expect(step1Card).toContainText('Confirm your email when Codeforces asks.');
    await expect(step1Card).toContainText(
      'Remember your username: you will type it in the form.',
    );

    const borderWidth = await step1Card.evaluate((el) => getComputedStyle(el).borderTopWidth);
    expect(borderWidth).toBe('2px');

    const registerLink = step1Card.getByRole('link', { name: /Create my Codeforces account/ });
    await expect(registerLink).toHaveAttribute('href', 'https://codeforces.com/register');
    await expect(registerLink).toHaveAttribute('target', '_blank');
    await expect(registerLink).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(registerLink).toContainText('(opens in a new tab)');
    const btnBox = await registerLink.boundingBox();
    expect(btnBox?.height ?? 0).toBeGreaterThanOrEqual(48);

    // Step 2-4 headings and copy
    const step2Heading = page.getByRole('heading', { level: 2, name: '2. Fill the registration form' });
    await expect(step2Heading).toHaveAttribute('tabindex', '-1');
    await expect(page.locator('main')).toContainText('Never phone numbers or email addresses.');
    await expect(page.locator('main')).toContainText(
      'Type your Codeforces username exactly. Not your email.',
    );
    await expect(
      page.getByRole('heading', {
        level: 2,
        name: '3. Type GECP-ICPC in your Codeforces Organization box',
      }),
    ).toBeVisible();
    const step3 = page.locator('#step-organization');
    await expect(step3).toContainText(
      'You are not joining a group. You only type this text in your profile.',
    );
    await expect(step3).toContainText('You do not need to fill in any other box on that page.');
    await expect(step3.locator('ol li')).toHaveText([
      'Log in to Codeforces.',
      'On the settings page, find the box named Organization.',
      'Type GECP-ICPC.',
      'Click Save changes.',
    ]);
    await expect(step3).toContainText(
      'If Codeforces asks you to log in first, log in, then press the button again.',
    );

    const orgSettingsLink = step3.getByRole('link', { name: /Open my Codeforces settings/ });
    await expect(orgSettingsLink).toHaveAttribute('href', 'https://codeforces.com/settings/social');
    await expect(orgSettingsLink).toHaveAttribute('target', '_blank');
    await expect(orgSettingsLink).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(orgSettingsLink).toContainText('(opens in a new tab)');
    await expect(step3.getByRole('button', { name: 'Copy GECP-ICPC' })).toBeVisible();

    const exampleBox = step3.locator('[aria-hidden="true"]');
    await expect(exampleBox).toContainText('Example of the box');
    await expect(exampleBox).toContainText('Picture only. You type on the Codeforces page.');
    await expect(exampleBox.locator('input, button, a')).toHaveCount(0);
    expect(await exampleBox.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
    expect(await step3.locator('code.select-all').evaluate((el) => getComputedStyle(el).userSelect)).toBe('all');

    await expect(
      page.getByRole('heading', { level: 2, name: '4. Check your status' }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Open registration form' })).toHaveAttribute(
      'href',
      'https://forms.gle/7Y5U7L9o2ftTZgLp8',
    );

    // Skip link moves keyboard focus cleanly to Step 2 heading with visible focus outline
    await page.getByRole('link', { name: 'I already have an account' }).click();
    await expect(step2Heading).toBeFocused();
    const step2Outline = await step2Heading.evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(step2Outline).not.toBe('none');

    // Keyboard tab order from Step 1 onward reaches Step 2 and Step 3 buttons
    await registerLink.focus();
    await expect(registerLink).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'I already have an account' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Open registration form' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'See the rules.' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(orgSettingsLink).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(step3.getByRole('button', { name: 'Copy GECP-ICPC' })).toBeFocused();

    // Check my status: empty input
    await page.getByLabel('Codeforces username').fill('   ');
    await page.getByRole('button', { name: 'Check my status' }).click();
    await expect(page.locator('main')).toContainText('Type your Codeforces username above');
    await expect(page.locator('main')).not.toContainText('We cannot see this handle yet.');

    // Check my status: email address warning
    await page.getByLabel('Codeforces username').fill('student@gecp.ac.in');
    await page.getByRole('button', { name: 'Check my status' }).click();
    await expect(
      page.getByText('That looks like an email address. Type your Codeforces username.'),
    ).toBeVisible();
    await expect(page.locator('main')).not.toContainText('We cannot see this handle yet.');

    // Check my status: verified handle via profile URL
    await page
      .getByLabel('Codeforces username')
      .fill('  https://codeforces.com/profile/AARAV_CP  ');
    await page.getByRole('button', { name: 'Check my status' }).click();
    const welcomeDialog = page.getByRole('dialog');
    await expect(welcomeDialog).toBeVisible();
    await welcomeDialog.getByRole('button', { name: 'Close' }).click();
    await expect(page.getByText('You are on the board.')).toBeVisible();
    await expect(page.getByRole('link', { name: /Open profile \(aarav_cp\)/i })).toHaveAttribute(
      'href',
      '/u/aarav_cp',
    );

    // Check my status: verified handle via @handle
    await page.getByLabel('Codeforces username').fill(' @aarav_cp ');
    await page.getByRole('button', { name: 'Check my status' }).click();
    await expect(page.getByText('You are on the board.')).toBeVisible();

    // Check my status: unlisted handle checklist and repeated Step 1 link
    await page.getByLabel('Codeforces username').fill('@someone_new');
    await page.getByRole('button', { name: 'Check my status' }).click();
    const statusBox = page.locator('#step-check-status [aria-live="polite"]');
    await expect(statusBox).toContainText('We cannot see this handle yet.');
    await expect(statusBox).toContainText('You created a Codeforces account.');
    const checklistOrgLink = statusBox.getByRole('link', {
      name: /Your Organization is set to GECP-ICPC/,
    });
    await expect(checklistOrgLink).toHaveAttribute('href', 'https://codeforces.com/settings/social');
    await expect(checklistOrgLink).toHaveAttribute('target', '_blank');
    await expect(checklistOrgLink).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(checklistOrgLink).toContainText('(opens in a new tab)');
    await expect(statusBox).toContainText('You typed the same username in the form.');
    await expect(statusBox).toContainText('The next update has run. It happens every 6 hours.');
    const retryRegisterLink = statusBox.getByRole('link', { name: /Create my Codeforces account/ });
    await expect(retryRegisterLink).toHaveAttribute('href', 'https://codeforces.com/register');
    await expect(retryRegisterLink).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(retryRegisterLink).toContainText('(opens in a new tab)');

    // Contrast check in both dark and light themes
    for (const theme of ['dark', 'light'] as const) {
      if (theme === 'light') {
        await page.getByRole('button', { name: /Switch to light theme/i }).click();
      }
      const vals = await page.evaluate(() => {
        const s = getComputedStyle(document.documentElement);
        return {
          surface: s.getPropertyValue('--surface').trim(),
          text: s.getPropertyValue('--text').trim(),
          muted: s.getPropertyValue('--muted').trim(),
          btnBg: s.getPropertyValue('--btn-primary-bg').trim(),
          btnText: s.getPropertyValue('--btn-primary-text').trim(),
        };
      });
      expect(
        contrastRatio(parseRgbOrHex(vals.text), parseRgbOrHex(vals.surface)),
        `${theme} text on surface`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(parseRgbOrHex(vals.muted), parseRgbOrHex(vals.surface)),
        `${theme} muted on surface`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(parseRgbOrHex(vals.btnText), parseRgbOrHex(vals.btnBg)),
        `${theme} primary button contrast`,
      ).toBeGreaterThanOrEqual(4.5);
    }

    // 360px responsive layout & full-width Step 1 CTA button & Step 3 button wrapping
    await page.setViewportSize({ width: 360, height: 740 });
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflow).toBe(false);
    const mobileBtnBox = await registerLink.boundingBox();
    const cardBox = await step1Card.boundingBox();
    expect(mobileBtnBox?.width ?? 0).toBeGreaterThan((cardBox?.width ?? 320) * 0.8);
    const settingsBtnBox = await orgSettingsLink.boundingBox();
    const copyBtnBox = await step3.getByRole('button', { name: 'Copy GECP-ICPC' }).boundingBox();
    expect((settingsBtnBox?.x ?? 0) + (settingsBtnBox?.width ?? 0)).toBeLessThanOrEqual(360);
    expect((copyBtnBox?.x ?? 0) + (copyBtnBox?.width ?? 0)).toBeLessThanOrEqual(360);

    // /selection includes new FAQ entry
    await page.goto('/selection');
    await expect(page.locator('#questions')).toContainText('I do not have a Codeforces account');
    await expect(page.locator('#questions')).toContainText(
      'Create one first. It takes about two minutes. Then fill the form.',
    );

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Join Step 3 copy button handles clipboard success and failure', async ({ page }) => {
    await page.clock.install();
    await mockDataJson(page);

    // 1. Mocked clipboard writeText success -> announces "Copied", clears after ~3s
    await page.addInitScript(() => {
      (window as unknown as { __copiedTexts?: string[] }).__copiedTexts = [];
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (text: string) => {
            (window as unknown as { __copiedTexts: string[] }).__copiedTexts.push(text);
          },
        },
      });
    });

    await page.goto('/join');
    const step3 = page.locator('#step-organization');
    const liveStatus = step3.locator('[role="status"][aria-live="polite"]');

    await step3.getByRole('button', { name: 'Copy GECP-ICPC' }).click();
    await expect(liveStatus).toHaveText('Copied');
    const copied = await page.evaluate(
      () => (window as unknown as { __copiedTexts: string[] }).__copiedTexts,
    );
    expect(copied).toEqual(['GECP-ICPC']);

    await page.clock.runFor(3100);
    await expect(liveStatus).toHaveText('');

    // 2. Clipboard failure -> selects GECP-ICPC text so it can be copied manually
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async () => {
            throw new Error('NotAllowedError');
          },
        },
      });
    });

    await page.goto('/join');
    await page.locator('#step-organization').getByRole('button', { name: 'Copy GECP-ICPC' }).click();
    await expect(page.locator('#step-organization [role="status"]')).toContainText('Ctrl+C');
    const selectedText = await page.evaluate(() => window.getSelection()?.toString() ?? '');
    expect(selectedText).toBe('GECP-ICPC');
  });

  test('Squads page shows verified handles only, sanitizes messages, and fits 390px', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await mockDataJson(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/squads');

    await expect(page.getByRole('heading', { level: 1, name: 'Squads' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'aarav_cp' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'priya_cf' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'dev_patel' })).toBeVisible();
    await expect(page.locator('main')).not.toContainText('unverified_ghost');
    await expect(page.locator('main')).toContainText(
      'Looking for a third teammate comfortable with C++ for weekly contests.',
    );

    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflow).toBe(false);
    expect(consoleErrors).toEqual([]);
  });

  test('Trial Sprint persists 7-day checklist in localStorage across reload', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto('/trial-sprint');
    await expect(page.getByRole('heading', { level: 1, name: 'Trial sprint' })).toBeVisible();
    await expect(page.getByText('localStorage', { exact: false })).toBeVisible();
    await expect(page.getByRole('checkbox')).toHaveCount(7);

    await page.getByRole('checkbox').nth(0).check();
    await page.getByRole('checkbox').nth(2).check();
    await expect(page.getByText('2 / 7 days complete')).toBeVisible();

    await page.reload();
    await expect(page.getByRole('checkbox').nth(0)).toBeChecked();
    await expect(page.getByRole('checkbox').nth(2)).toBeChecked();
    await expect(page.getByText('2 / 7 days complete')).toBeVisible();

    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(page.getByText('0 / 7 days complete')).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });
});
