import { useEffect, useState } from 'react';

const HIDE_BALLOON_TIP_STORAGE_KEY = 'gecp-hide-balloon-tip';
const BALLOON_TIP_EVENT = 'gecp:balloon-tip-change';
let fallbackHidden = false;

export function isBalloonTipHidden(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    return window.localStorage.getItem(HIDE_BALLOON_TIP_STORAGE_KEY) === 'true';
  } catch {
    return fallbackHidden;
  }
}

export function setBalloonTipHidden(hidden: boolean): void {
  fallbackHidden = hidden;
  if (typeof window === 'undefined') {
    return;
  }
  try {
    if (hidden) {
      window.localStorage.setItem(HIDE_BALLOON_TIP_STORAGE_KEY, 'true');
    } else {
      window.localStorage.removeItem(HIDE_BALLOON_TIP_STORAGE_KEY);
    }
  } catch {
    // Keep in-memory state only if storage is blocked.
  }
  window.dispatchEvent(new CustomEvent(BALLOON_TIP_EVENT));
}

export function useBalloonTipHidden(): [boolean, (hidden: boolean) => void] {
  const [hidden, setHiddenState] = useState<boolean>(isBalloonTipHidden);

  useEffect(() => {
    const sync = () => {
      setHiddenState(isBalloonTipHidden());
    };
    window.addEventListener(BALLOON_TIP_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(BALLOON_TIP_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return [hidden, setBalloonTipHidden];
}
