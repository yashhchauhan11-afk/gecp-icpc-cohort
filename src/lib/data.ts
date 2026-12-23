import scoringConfig from '../../config/scoring.json';
import seasonConfig from '../../config/season.json';
import { getCurrentIstWeekStart, type WeeklyContestConfig } from './ist';

export interface WeekEntry {
  start: string;
  solves: number;
  contests: number;
  upsolves: number;
  balloons: number[];
  skippedUnrated?: number;
  skippedBelowFloor?: number;
}

export interface ScoreBreakdown {
  consistency: number;
  contests: number;
  growth: number;
  mock: number;
  total: number;
}

export interface MemberRecord {
  handle: string;
  name: string;
  year: string;
  verified: boolean;
  verifiedOn?: string;
  rating: number | null;
  maxRating: number | null;
  weeks: WeekEntry[];
  streakWeeks: number;
  badges: string[];
  score: ScoreBreakdown;
}

export interface DataPayload {
  generatedAt: string;
  season: {
    start: string;
    end: string;
    weeksCounted: number;
  };
  members: MemberRecord[];
  squads: Array<{
    id: string;
    handles: string[];
    seeking: string;
    message: string;
    practiceDays: string;
  }>;
  meta: {
    syncOk: boolean;
    failedHandles: string[];
  };
}

export interface SeasonalConfig {
  name?: string;
  from?: string;
  to?: string;
}

export interface EarlyBoardConfig {
  exampleUntilMembers?: number;
  foundingBadgeCount?: number;
  foundingBadgeUntil?: string;
}

export const SEASON_CONFIG = seasonConfig as {
  start: string;
  end: string;
  timezone: string;
  siteUrl?: string;
  repoPublic?: boolean;
  seasonal?: SeasonalConfig;
  earlyBoard?: EarlyBoardConfig;
  weeklyContest?: WeeklyContestConfig;
  sheets?: { membersCsvUrl?: string; squadsCsvUrl?: string };
  forms?: { joinUrl?: string; conductReportUrl?: string; report?: string };
  links?: { whatsapp?: string };
};

export const SCORING_CONFIG = scoringConfig;

export const BALLOON_BANDS = [
  { index: 0, label: '800', color: 'var(--balloon-0)' },
  { index: 1, label: '900–1000', color: 'var(--balloon-1)' },
  { index: 2, label: '1100–1200', color: 'var(--balloon-2)' },
  { index: 3, label: '1300–1400', color: 'var(--balloon-3)' },
  { index: 4, label: '1500–1700', color: 'var(--balloon-4)' },
  { index: 5, label: '1800+', color: 'var(--balloon-5)' },
] as const;

export async function fetchCohortData(): Promise<DataPayload> {
  const response = await fetch('/data.json', { cache: 'no-cache' });
  if (!response.ok) {
    throw new Error('Could not load the scoreboard. Try again in a minute.');
  }
  const payload = (await response.json()) as DataPayload;
  return payload;
}

export function computeWeeklyLeaguePoints(week: Pick<WeekEntry, 'solves' | 'contests' | 'upsolves'>): number {
  const { maxSolvesPerWeek, pointsPerSolve, pointsPerRatedContest, pointsPerUpsolve } =
    SCORING_CONFIG.league;
  return (
    Math.min(week.solves, maxSolvesPerWeek) * pointsPerSolve +
    week.contests * pointsPerRatedContest +
    week.upsolves * pointsPerUpsolve
  );
}

export function getMemberWeek(member: MemberRecord, weekStart: string): WeekEntry {
  const found = member.weeks.find((w) => w.start === weekStart);
  if (found) {
    return {
      ...found,
      skippedUnrated: found.skippedUnrated ?? 0,
      skippedBelowFloor: found.skippedBelowFloor ?? 0,
    };
  }
  return {
    start: weekStart,
    solves: 0,
    contests: 0,
    upsolves: 0,
    balloons: [],
    skippedUnrated: 0,
    skippedBelowFloor: 0,
  };
}

export interface RankedWeeklyRow {
  rank: number;
  member: MemberRecord;
  week: WeekEntry;
  points: number;
}

function compareVerifiedOnAsc(a?: string, b?: string): number {
  const left = a?.trim() || '\uffff';
  const right = b?.trim() || '\uffff';
  return left.localeCompare(right);
}

/**
 * Rank members for a given IST week: descending by weekly league points,
 * then ascending by verifiedOn date, then ascending by handle.
 * When minPoints > 0 (e.g. Home top-5), rank reflects the filtered list.
 */
export function rankWeeklyMembers(
  members: MemberRecord[],
  weekStart: string = getCurrentIstWeekStart(),
  minPoints = 0,
): RankedWeeklyRow[] {
  const rows = members
    .map((member) => {
      const week = getMemberWeek(member, weekStart);
      const points = computeWeeklyLeaguePoints(week);
      return { member, week, points };
    })
    .filter((row) => row.points >= minPoints)
    .sort((a, b) => {
      if (b.points !== a.points) {
        return b.points - a.points;
      }
      const verifiedCmp = compareVerifiedOnAsc(a.member.verifiedOn, b.member.verifiedOn);
      if (verifiedCmp !== 0) {
        return verifiedCmp;
      }
      return a.member.handle.toLowerCase().localeCompare(b.member.handle.toLowerCase());
    });

  return rows.map((row, index) => ({
    rank: index + 1,
    ...row,
  }));
}

/** Rank members by season total score descending, then verifiedOn ascending, then handle ascending. */
export function rankSeasonMembers(members: MemberRecord[]): Array<{ rank: number; member: MemberRecord }> {
  return [...members]
    .sort((a, b) => {
      if (b.score.total !== a.score.total) {
        return b.score.total - a.score.total;
      }
      const verifiedCmp = compareVerifiedOnAsc(a.verifiedOn, b.verifiedOn);
      if (verifiedCmp !== 0) {
        return verifiedCmp;
      }
      return a.handle.toLowerCase().localeCompare(b.handle.toLowerCase());
    })
    .map((member, index) => ({
      rank: index + 1,
      member,
    }));
}

/** Return the most recently verified members (newest verifiedOn first, then handle). */
export function getNewestMembers(members: MemberRecord[], limit = 5): MemberRecord[] {
  return members
    .filter((m) => m.verified)
    .slice()
    .sort((a, b) => {
      const left = a.verifiedOn?.trim() || '';
      const right = b.verifiedOn?.trim() || '';
      if (left !== right) {
        return right.localeCompare(left);
      }
      return a.handle.toLowerCase().localeCompare(b.handle.toLowerCase());
    })
    .slice(0, limit);
}

export function describeBalloons(balloons: number[]): string {
  if (balloons.length === 0) {
    return 'No quality solves this week.';
  }
  const counts = new Map<number, number>();
  for (const band of balloons) {
    counts.set(band, (counts.get(band) ?? 0) + 1);
  }
  const parts: string[] = [];
  for (const band of BALLOON_BANDS) {
    const count = counts.get(band.index);
    if (count) {
      parts.push(`${count} at ${band.label}`);
    }
  }
  const noun = balloons.length === 1 ? 'quality solve' : 'quality solves';
  return `${balloons.length} ${noun}: ${parts.join(', ')}.`;
}
