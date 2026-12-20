import { SEASON_CONFIG } from './data';
import { getIstParts } from './ist';

const HIDE_SEASONAL_STORAGE_KEY = 'gecp-hide-seasonal';
let fallbackHidden = false;

function padTwo(value: number): string {
  return String(value).padStart(2, '0');
}

export function getIstDateString(now: Date = new Date()): string {
  const parts = getIstParts(now);
  return `${parts.year}-${padTwo(parts.month + 1)}-${padTwo(parts.day)}`;
}

export function getConfiguredSeasonName(now: Date = new Date()): string | null {
  const seasonal = SEASON_CONFIG.seasonal;
  const name = seasonal?.name?.trim() ?? '';
  const from = seasonal?.from?.trim() ?? '';
  const to = seasonal?.to?.trim() ?? '';
  if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    return null;
  }
  const todayIst = getIstDateString(now);
  return todayIst >= from && todayIst <= to ? name : null;
}

export function isSeasonalHidden(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    return window.localStorage.getItem(HIDE_SEASONAL_STORAGE_KEY) === 'true';
  } catch {
    return fallbackHidden;
  }
}

export function setSeasonalHidden(hidden: boolean): void {
  fallbackHidden = hidden;
  if (typeof window === 'undefined') {
    return;
  }
  try {
    if (hidden) {
      window.localStorage.setItem(HIDE_SEASONAL_STORAGE_KEY, 'true');
    } else {
      window.localStorage.removeItem(HIDE_SEASONAL_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}

export function syncSeasonalAttribute(now: Date = new Date()): string | null {
  const seasonName = getConfiguredSeasonName(now);
  const active = seasonName && !isSeasonalHidden() ? seasonName : null;
  if (typeof document !== 'undefined') {
    if (active) {
      document.documentElement.dataset.season = active;
    } else {
      delete document.documentElement.dataset.season;
    }
  }
  return active;
}
