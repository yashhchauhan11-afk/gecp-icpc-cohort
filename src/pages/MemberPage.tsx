import { Link, useParams } from 'react-router-dom';
import { BalloonLegend } from '../components/BalloonLegend';
import { BalloonRow } from '../components/BalloonRow';
import { DataErrorNotice } from '../components/DataErrorNotice';
import { PageIntro } from '../components/PageIntro';
import {
  computeWeeklyLeaguePoints,
  formatMockScore,
  SCORING_CONFIG,
  SEASON_CONFIG,
} from '../lib/data';
import { formatShortDate, getSeasonWeekStarts } from '../lib/ist';
import { useCohortData } from '../lib/useCohortData';

function heatmapCellStyle(solves: number): { backgroundColor: string; opacity: number } {
  if (solves <= 0) {
    return { backgroundColor: 'var(--bg)', opacity: 1 };
  }
  if (solves <= 2) {
    return { backgroundColor: 'var(--balloon-3)', opacity: 0.35 };
  }
  if (solves <= 4) {
    return { backgroundColor: 'var(--balloon-3)', opacity: 0.55 };
  }
  if (solves <= 7) {
    return { backgroundColor: 'var(--balloon-3)', opacity: 0.8 };
  }
  return { backgroundColor: 'var(--balloon-3)', opacity: 1 };
}

export function MemberPage() {
  const { handle = '' } = useParams<{ handle: string }>();
  const { data, loading, error, retry } = useCohortData();

  const normalizedHandle = handle.trim().toLowerCase();
  const member = data?.members.find((m) => m.handle.toLowerCase() === normalizedHandle) ?? null;

  if (loading) {
    return (
      <PageIntro
        title={handle ? `Member: ${handle}` : 'Member profile'}
        description="Individual rating line, practice streak, weekly balloons, and season solve history."
      >
        <p className="text-sm text-[var(--muted)]">Loading member profile…</p>
      </PageIntro>
    );
  }

  if (error) {
    return (
      <PageIntro
        title={handle ? `Member: ${handle}` : 'Member profile'}
        description="Individual rating line, practice streak, weekly balloons, and season solve history."
      >
        <DataErrorNotice message={error} onRetry={retry} />
      </PageIntro>
    );
  }

  if (!member) {
    return (
      <PageIntro
        title={handle ? `Member: ${handle}` : 'Member profile'}
        description="Only verified cohort members with consent appear on this portal."
      >
        <div className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5 space-y-3">
          <p className="max-w-[75ch] text-sm text-[var(--muted)]">
            No verified member with handle <span className="font-medium text-[var(--text)]">{handle}</span> was found in the latest sync.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link to="/board" className="btn-secondary">
              Back to scoreboard
            </Link>
            <Link to="/join" className="btn-primary">
              Join the cohort
            </Link>
          </div>
        </div>
      </PageIntro>
    );
  }

  const seasonWeeks = getSeasonWeekStarts(SEASON_CONFIG.start, SEASON_CONFIG.end);
  const seasonWeekSet = new Set(seasonWeeks);
  const solvesByWeek = new Map(member.weeks.map((w) => [w.start, w]));
  const totalSeasonSolves = member.weeks.reduce(
    (sum, week) => (seasonWeekSet.has(week.start) ? sum + week.solves : sum),
    0,
  );
  const growthMinSolves = SCORING_CONFIG.targets.growthMinSeasonSolves ?? 16;
  const needsGrowthSolves = totalSeasonSolves < growthMinSolves && member.score.growth === 0;
  const maxWeekSolves = SCORING_CONFIG.maxQualitySolvesPerWeek;
  const totalSkippedUnrated = member.weeks.reduce(
    (sum, week) => sum + (week.skippedUnrated ?? 0),
    0,
  );
  const totalSkippedBelowFloor = member.weeks.reduce(
    (sum, week) => sum + (week.skippedBelowFloor ?? 0),
    0,
  );

  const currentRating = member.rating;
  const maxRating = member.maxRating;
  const ratingFillPct =
    currentRating !== null && maxRating !== null && maxRating > 0
      ? Math.max(8, Math.min(100, Math.round((currentRating / maxRating) * 100)))
      : 0;

  return (
    <PageIntro
      title={member.name}
      description={`${member.handle} · ${member.year}`}
    >
      <div className="flex flex-wrap items-center gap-3">
        <a
          href={`https://codeforces.com/profile/${encodeURIComponent(member.handle)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-primary"
        >
          Codeforces profile
        </a>
        <Link to="/board" className="btn-secondary">
          All members
        </Link>
      </div>

      <section
        aria-label="Rating and streak summary"
        className="grid gap-4 sm:grid-cols-2"
      >
        <div className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5 space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-heading text-base font-semibold text-[var(--text)]">
              Rating line
            </h2>
            {currentRating !== null && maxRating !== null && (
              <span className="tabular-nums text-xs text-[var(--muted)]">
                Peak {maxRating}
              </span>
            )}
          </div>

          <p className="tabular-nums text-2xl font-bold text-[var(--text)]">
            {currentRating !== null ? currentRating : 'Unrated'}
          </p>

          <div
            aria-label={
              currentRating !== null && maxRating !== null
                ? `Current rating ${currentRating} out of peak ${maxRating}`
                : 'Unrated on Codeforces'
            }
            className="h-2 w-full overflow-hidden rounded-full border border-[var(--line)] bg-[var(--bg)]"
          >
            <div
              className="h-full rounded-full"
              style={{
                width: `${ratingFillPct}%`,
                backgroundColor: 'var(--balloon-3)',
              }}
            />
          </div>

          <p className="tabular-nums text-xs text-[var(--muted)]">
            Season score: {member.score.total.toFixed(1)} / 100
          </p>
        </div>

        <div className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5 space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-heading text-base font-semibold text-[var(--text)]">
              Streak and badges
            </h2>
            <span className="tabular-nums text-sm font-semibold text-[var(--text)]">
              {member.streakWeeks} {member.streakWeeks === 1 ? 'week' : 'weeks'}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {member.badges.map((badge) => (
              <span
                key={badge}
                className="rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 text-xs font-medium text-[var(--text)]"
              >
                {badge}
              </span>
            ))}
          </div>

          <dl className="grid grid-cols-2 gap-2 pt-1 text-xs tabular-nums text-[var(--muted)] sm:grid-cols-4">
            <div>
              <dt>Consistency</dt>
              <dd className="font-medium text-[var(--text)]">{member.score.consistency.toFixed(1)}/40</dd>
            </div>
            <div>
              <dt>Contests</dt>
              <dd className="font-medium text-[var(--text)]">{member.score.contests.toFixed(1)}/25</dd>
            </div>
            <div>
              <dt>Growth</dt>
              <dd className="font-medium text-[var(--text)]">{member.score.growth.toFixed(1)}/20</dd>
              {needsGrowthSolves && (
                <span className="block text-[11px] text-[var(--muted)]">
                  Needs {growthMinSolves} solves
                </span>
              )}
            </div>
            <div>
              <dt>Mock</dt>
              <dd className="font-medium text-[var(--text)]">
                {formatMockScore(member.score.mock, true)}
              </dd>
              {member.score.mock === null && (
                <span className="block text-[11px] text-[var(--muted)]">
                  — means not scored yet
                </span>
              )}
            </div>
          </dl>
        </div>
      </section>

      <section
        aria-label="Weekly practice bars"
        className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-heading text-base font-semibold text-[var(--text)]">
            Weekly quality solves
          </h2>
          <BalloonLegend />
        </div>

        {member.weeks.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">
            No weekly practice entries have been recorded yet.
          </p>
        ) : (
          <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
            {[...member.weeks].reverse().map((week) => {
              const barPct = Math.min(100, Math.round((week.solves / maxWeekSolves) * 100));
              const pts = computeWeeklyLeaguePoints(week);
              return (
                <div key={week.start} className="space-y-2 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="tabular-nums font-medium text-[var(--text)]">
                      Week of {formatShortDate(week.start)}
                    </span>
                    <span className="tabular-nums text-[var(--muted)]">
                      {week.solves} solves · {week.contests} contests · {week.upsolves} upsolves · {pts} pts
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-[4px] border border-[var(--line)] bg-[var(--bg)]">
                    <div
                      className="h-full rounded-[4px]"
                      style={{
                        width: `${barPct}%`,
                        backgroundColor: 'var(--balloon-2)',
                      }}
                    />
                  </div>
                  <BalloonRow balloons={week.balloons} memberName={`${member.name} (${week.start})`} />
                </div>
              );
            })}
          </div>
        )}

        {(totalSkippedUnrated > 0 || totalSkippedBelowFloor > 0) && (
          <div
            aria-label="Accepted problems not counted"
            className="space-y-1.5 border-t border-[var(--line)] pt-3 text-xs leading-relaxed text-[var(--muted)]"
          >
            {totalSkippedUnrated > 0 && (
              <p>
                {totalSkippedUnrated} accepted problems have no Codeforces rating yet. They count
                automatically when a rating appears.
              </p>
            )}
            {totalSkippedBelowFloor > 0 && (
              <p>
                {totalSkippedBelowFloor} accepted problems are below the quality level for your
                rating. They do not count.
              </p>
            )}
            <p>
              <Link
                to="/selection#what-counts"
                className="font-medium text-[var(--text)] underline decoration-[var(--muted)] underline-offset-4 hover:text-[var(--focus)]"
              >
                See what counts
              </Link>
            </p>
          </div>
        )}
      </section>

      <section
        aria-label="Season solve heatmap"
        className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-heading text-base font-semibold text-[var(--text)]">
            Season heatmap
          </h2>
          <span className="tabular-nums text-xs text-[var(--muted)]">
            {SEASON_CONFIG.start} to {SEASON_CONFIG.end} ({seasonWeeks.length} weeks)
          </span>
        </div>

        <div className="grid grid-cols-7 gap-1.5 sm:grid-cols-14" role="list" aria-label="Season weeks">
          {seasonWeeks.map((weekStart) => {
            const entry = solvesByWeek.get(weekStart);
            const solves = entry?.solves ?? 0;
            const style = heatmapCellStyle(solves);
            const label = `Week of ${weekStart}: ${solves} quality ${solves === 1 ? 'solve' : 'solves'}`;
            return (
              <div
                key={weekStart}
                role="listitem"
                title={label}
                aria-label={label}
                className="flex aspect-square items-center justify-center rounded-[4px] border border-[var(--line)] text-[11px] tabular-nums text-[var(--text)]"
                style={style}
              >
                <span className="sr-only">{label}</span>
                {solves > 0 ? solves : ''}
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
          <span>0 solves</span>
          <span className="inline-block h-3 w-3 rounded-[4px] border border-[var(--line)] bg-[var(--bg)]" aria-hidden="true" />
          <span className="inline-block h-3 w-3 rounded-[4px] border border-[var(--line)]" style={heatmapCellStyle(2)} aria-hidden="true" />
          <span className="inline-block h-3 w-3 rounded-[4px] border border-[var(--line)]" style={heatmapCellStyle(4)} aria-hidden="true" />
          <span className="inline-block h-3 w-3 rounded-[4px] border border-[var(--line)]" style={heatmapCellStyle(6)} aria-hidden="true" />
          <span className="inline-block h-3 w-3 rounded-[4px] border border-[var(--line)]" style={heatmapCellStyle(10)} aria-hidden="true" />
          <span>10 solves</span>
        </div>
      </section>
    </PageIntro>
  );
}
