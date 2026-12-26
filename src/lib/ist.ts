const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const WEEKDAY_MAP: Record<string, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

export interface IstParts {
  year: number;
  month: number; // 0-11
  day: number; // 1-31
  dayOfWeek: number; // 0=Sun..6=Sat
  hours: number;
  minutes: number;
  seconds: number;
}

/** Return calendar and clock fields in fixed UTC+05:30 (IST), ignoring browser timezone. */
export function getIstParts(date: Date = new Date()): IstParts {
  const shifted = new Date(date.getTime() + IST_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    dayOfWeek: shifted.getUTCDay(),
    hours: shifted.getUTCHours(),
    minutes: shifted.getUTCMinutes(),
    seconds: shifted.getUTCSeconds(),
  };
}

/** Return YYYY-MM-DD for the Monday of the current IST week. */
export function getCurrentIstWeekStart(now: Date = new Date()): string {
  const parts = getIstParts(now);
  const daysSinceMonday = (parts.dayOfWeek + 6) % 7;
  const mondayUtc = Date.UTC(parts.year, parts.month, parts.day - daysSinceMonday);
  return new Date(mondayUtc).toISOString().slice(0, 10);
}

/** Parse YYYY-MM-DD as UTC midnight Date for pure calendar arithmetic. */
function parseIsoDateUtc(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/** Format "2026-12-21".."2027-06-30" as "Dec 2026–Jun 2027" from config dates. */
export function formatSeasonRangeLabel(startIso: string, endIso: string): string {
  const start = parseIsoDateUtc(startIso);
  const end = parseIsoDateUtc(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return `${startIso}–${endIso}`;
  }
  const startLabel = start.toLocaleDateString('en-GB', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const endLabel = end.toLocaleDateString('en-GB', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return `${startLabel}–${endLabel}`;
}

function getSelectionDateUtc(endIso: string): Date | null {
  const end = parseIsoDateUtc(endIso);
  if (Number.isNaN(end.getTime())) {
    return null;
  }
  return new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 1));
}

/** Return the month + year following season end (e.g. "July 2027" for 2027-06-30). */
export function getSeasonSelectionMonthLabel(endIso: string): string {
  const d = getSelectionDateUtc(endIso);
  if (!d) {
    return endIso;
  }
  return d.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** Return short month + year following season end (e.g. "Jul 2027" for 2027-06-30). */
export function getSeasonSelectionMonthShortLabel(endIso: string): string {
  const d = getSelectionDateUtc(endIso);
  if (!d) {
    return endIso;
  }
  return d.toLocaleDateString('en-GB', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** Return 1-based IST season week N of total M weeks (0 if before season start). */
export function getCurrentSeasonWeekNumber(
  seasonStart: string,
  seasonEnd: string,
  now: Date = new Date(),
): { weekNumber: number; totalWeeks: number } {
  const weeks = getSeasonWeekStarts(seasonStart, seasonEnd);
  const totalWeeks = weeks.length;
  if (totalWeeks === 0) {
    return { weekNumber: 0, totalWeeks: 0 };
  }
  const currentWeek = getCurrentIstWeekStart(now);
  if (currentWeek < weeks[0]) {
    return { weekNumber: 0, totalWeeks };
  }
  const idx = weeks.indexOf(currentWeek);
  if (idx !== -1) {
    return { weekNumber: idx + 1, totalWeeks };
  }
  if (currentWeek > weeks[totalWeeks - 1]) {
    return { weekNumber: totalWeeks, totalWeeks };
  }
  return { weekNumber: 0, totalWeeks };
}

/** Return Monday YYYY-MM-DD strings covering [seasonStart, seasonEnd]. */
export function getSeasonWeekStarts(seasonStart: string, seasonEnd: string): string[] {
  const start = parseIsoDateUtc(seasonStart);
  const end = parseIsoDateUtc(seasonEnd);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return [];
  }
  const startDow = (start.getUTCDay() + 6) % 7;
  const endDow = (end.getUTCDay() + 6) % 7;
  const firstMondayMs = start.getTime() - startDow * DAY_MS;
  const lastMondayMs = end.getTime() - endDow * DAY_MS;

  const weeks: string[] = [];
  for (let ms = firstMondayMs; ms <= lastMondayMs; ms += 7 * DAY_MS) {
    weeks.push(new Date(ms).toISOString().slice(0, 10));
  }
  return weeks;
}

export interface WeeklyContestConfig {
  day?: string;
  time?: string;
  timezone?: string;
  link?: string;
}

export interface NextContestCountdown {
  targetUtcMs: number;
  remainingMs: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  scheduleLabel: string;
  link: string;
}

/** Compute time remaining until next configured weekly contest in fixed IST (UTC+05:30). */
export function getNextWeeklyContest(
  weeklyContest: WeeklyContestConfig | undefined | null,
  now: Date = new Date(),
): NextContestCountdown | null {
  if (!weeklyContest) {
    return null;
  }
  const dayRaw = (weeklyContest.day ?? '').trim();
  const timeRaw = (weeklyContest.time ?? '').trim();
  if (!dayRaw || !timeRaw) {
    return null;
  }

  const targetDow = WEEKDAY_MAP[dayRaw.toLowerCase()];
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeRaw);
  if (targetDow === undefined || !match) {
    return null;
  }
  const targetHour = Number(match[1]);
  const targetMinute = Number(match[2]);
  if (targetHour > 23 || targetMinute > 59) {
    return null;
  }

  const parts = getIstParts(now);
  const daysAhead = (targetDow - parts.dayOfWeek + 7) % 7;
  let targetUtcMs =
    Date.UTC(parts.year, parts.month, parts.day + daysAhead, targetHour, targetMinute, 0) -
    IST_OFFSET_MS;

  if (targetUtcMs <= now.getTime()) {
    targetUtcMs += 7 * DAY_MS;
  }

  const remainingMs = Math.max(0, targetUtcMs - now.getTime());
  const totalSeconds = Math.floor(remainingMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const tzLabel = (weeklyContest.timezone ?? 'IST').trim() || 'IST';
  return {
    targetUtcMs,
    remainingMs,
    days,
    hours,
    minutes,
    seconds,
    scheduleLabel: `${dayRaw} at ${timeRaw} ${tzLabel}`,
    link: (weeklyContest.link ?? '').trim(),
  };
}

/** Format YYYY-MM-DD as short readable label, e.g. "14 Dec". */
export function formatShortDate(iso: string): string {
  const d = parseIsoDateUtc(iso);
  if (Number.isNaN(d.getTime())) {
    return iso;
  }
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

export function formatShortDateWithYear(iso: string): string {
  const d = parseIsoDateUtc(iso);
  if (Number.isNaN(d.getTime())) {
    return iso;
  }
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** Return true when weekStart (YYYY-MM-DD) is set and more than 7 days before today in IST. */
export function isWeekStartStale(
  weekStart: string | undefined | null,
  now: Date = new Date(),
): boolean {
  const trimmed = (weekStart ?? '').trim();
  if (!trimmed) {
    return false;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) {
    return true;
  }
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  if (
    parsed.getUTCFullYear() !== y ||
    parsed.getUTCMonth() !== m - 1 ||
    parsed.getUTCDate() !== d
  ) {
    return true;
  }
  const ist = getIstParts(now);
  const todayIstMs = Date.UTC(ist.year, ist.month, ist.day);
  const ageDays = (todayIstMs - parsed.getTime()) / DAY_MS;
  return ageDays > 7;
}
