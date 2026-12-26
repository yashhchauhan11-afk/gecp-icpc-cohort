import { useEffect, useState } from 'react';

export const MY_HANDLE_STORAGE_KEY = 'gecp-my-handle';
export const WELCOMED_PREFIX = 'gecp-welcomed:';
export const HANDLE_EXPIRY_MS = 30 * 24 * 60 * 60 * 1000;
const ONBOARDING_FORGET_EVENT = 'gecp:onboarding-forget';
const ONBOARDING_SET_EVENT = 'gecp:onboarding-set';

interface StoredHandleRecord {
  handle: string;
  savedAt: number;
}

export function isLocalStorageAvailable(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    const testKey = 'gecp-storage-probe';
    window.localStorage.setItem(testKey, '1');
    window.localStorage.removeItem(testKey);
    return true;
  } catch {
    return false;
  }
}

function dispatchOnboardingEvent(name: string): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(name));
  }
}

export function getRememberedHandle(nowMs: number = Date.now()): string | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(MY_HANDLE_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<StoredHandleRecord>;
    const handle = typeof parsed?.handle === 'string' ? parsed.handle.trim().toLowerCase() : '';
    const savedAt = typeof parsed?.savedAt === 'number' ? parsed.savedAt : NaN;
    if (!handle || !Number.isFinite(savedAt)) {
      window.localStorage.removeItem(MY_HANDLE_STORAGE_KEY);
      return null;
    }
    if (nowMs - savedAt > HANDLE_EXPIRY_MS) {
      window.localStorage.removeItem(MY_HANDLE_STORAGE_KEY);
      return null;
    }
    return handle;
  } catch {
    return null;
  }
}

export function setRememberedHandle(handle: string, nowMs: number = Date.now()): boolean {
  const clean = handle.trim().toLowerCase();
  if (!clean || typeof window === 'undefined') {
    return false;
  }
  try {
    const record: StoredHandleRecord = { handle: clean, savedAt: nowMs };
    window.localStorage.setItem(MY_HANDLE_STORAGE_KEY, JSON.stringify(record));
    dispatchOnboardingEvent(ONBOARDING_SET_EVENT);
    return true;
  } catch {
    return false;
  }
}

export function clearRememberedHandle(): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.removeItem(MY_HANDLE_STORAGE_KEY);
  } catch {
    // Ignore blocked storage errors.
  }
  dispatchOnboardingEvent(ONBOARDING_FORGET_EVENT);
}

export function useRememberedHandle(listenToSet = true): [string | null, () => void] {
  const [handle, setHandle] = useState<string | null>(() => getRememberedHandle());

  useEffect(() => {
    const sync = () => {
      setHandle(getRememberedHandle());
    };
    window.addEventListener(ONBOARDING_FORGET_EVENT, sync);
    window.addEventListener('storage', sync);
    if (listenToSet) {
      window.addEventListener(ONBOARDING_SET_EVENT, sync);
    }
    return () => {
      window.removeEventListener(ONBOARDING_FORGET_EVENT, sync);
      window.removeEventListener('storage', sync);
      if (listenToSet) {
        window.removeEventListener(ONBOARDING_SET_EVENT, sync);
      }
    };
  }, [listenToSet]);

  return [handle, clearRememberedHandle];
}

export function isMemberWelcomed(handle: string): boolean {
  const clean = handle.trim().toLowerCase();
  if (!clean || typeof window === 'undefined') {
    return false;
  }
  try {
    return window.localStorage.getItem(`${WELCOMED_PREFIX}${clean}`) === '1';
  } catch {
    return false;
  }
}

export function markMemberWelcomed(handle: string): void {
  const clean = handle.trim().toLowerCase();
  if (!clean || typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(`${WELCOMED_PREFIX}${clean}`, '1');
  } catch {
    // Ignore blocked storage errors.
  }
}

/**
 * Format welcome heading from the first word of a member's name:
 * letters only, at most 20 chars, capitalised only if ALL CAPS; falls back to "You're in!".
 */
export function formatWelcomeHeading(name: string): string {
  const firstWord = (name ?? '').trim().split(/\s+/)[0] ?? '';
  const lettersOnly = firstWord.replace(/[^\p{L}]/gu, '').slice(0, 20);
  if (!lettersOnly) {
    return "You're in!";
  }
  const isAllCaps =
    lettersOnly === lettersOnly.toUpperCase() && lettersOnly !== lettersOnly.toLowerCase();
  const formatted = isAllCaps
    ? lettersOnly[0].toUpperCase() + lettersOnly.slice(1).toLowerCase()
    : lettersOnly;
  return `You're in, ${formatted}!`;
}
