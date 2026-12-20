import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BalloonLegend } from '../components/BalloonLegend';
import { BalloonRow } from '../components/BalloonRow';
import { DataErrorNotice } from '../components/DataErrorNotice';
import { PageIntro } from '../components/PageIntro';
import { rankWeeklyMembers, SEASON_CONFIG } from '../lib/data';
import { formatShortDate, getCurrentIstWeekStart, getNextWeeklyContest } from '../lib/ist';
import { useCohortData } from '../lib/useCohortData';

function padTwo(value: number): string {
  return String(value).padStart(2, '0');
}

export function HomePage() {
  const { data, loading, error, retry } = useCohortData();
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const currentWeekStart = getCurrentIstWeekStart(now);
  const countdown = getNextWeeklyContest(SEASON_CONFIG.weeklyContest, now);
  const topFive = data ? rankWeeklyMembers(data.members, currentWeekStart, 1).slice(0, 5) : [];

  return (
    <PageIntro
      title="GECP ICPC practice room"
      documentTitle="Home"
      description="Track weekly Codeforces practice, prepare for ICPC regionals, and find teammates for the July 2027 team selection."
    >
      <div className="flex flex-wrap items-center gap-3">
        <Link to="/join" className="btn-primary">
          Join the cohort
        </Link>
        <Link to="/board" className="btn-secondary">
          Open the board
        </Link>
        <Link to="/selection" className="btn-secondary">
          How selection works
        </Link>
      </div>

      {countdown && (
        <section
          aria-label="Next weekly contest"
          className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-heading text-lg font-semibold text-[var(--text)]">
                Next weekly contest
              </h2>
              <p className="text-sm text-[var(--muted)]">{countdown.scheduleLabel}</p>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <div
                aria-label="Countdown to weekly contest"
                className="flex items-baseline gap-3 tabular-nums text-[var(--text)]"
              >
                <span className="text-xl font-bold">{countdown.days}d</span>
                <span className="text-xl font-bold">{padTwo(countdown.hours)}h</span>
                <span className="text-xl font-bold">{padTwo(countdown.minutes)}m</span>
                <span className="text-xl font-bold">{padTwo(countdown.seconds)}s</span>
              </div>

              {countdown.link ? (
                <a
                  href={countdown.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary"
                >
                  Open contest group
                </a>
              ) : (
                <Link to="/contests" className="btn-secondary">
                  Contest schedule
                </Link>
              )}
            </div>
          </div>
        </section>
      )}

      <section
        aria-label="This week's top 5 scoreboard"
        className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-heading text-lg font-semibold text-[var(--text)]">
            This week’s top 5
          </h2>
          <span className="tabular-nums text-xs text-[var(--muted)]">
            Week of {formatShortDate(currentWeekStart)} (IST)
          </span>
        </div>

        <BalloonLegend />

        {loading && (
          <p className="text-sm text-[var(--muted)]">Loading this week’s scoreboard…</p>
        )}

        {!loading && error && <DataErrorNotice message={error} onRetry={retry} />}

        {!loading && !error && topFive.length === 0 && (
          <div className="rounded-[4px] border border-[var(--line)] bg-[var(--bg)] p-4 space-y-3">
            <p className="max-w-[75ch] text-sm text-[var(--muted)]">
              No points have been logged for this week yet. Join the cohort and verify your Codeforces handle to appear on the board.
            </p>
            <div>
              <Link to="/join" className="btn-primary">
                Join the cohort
              </Link>
            </div>
          </div>
        )}

        {!loading && !error && topFive.length > 0 && (
          <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
            {topFive.map((row, idx) => (
              <div
                key={row.member.handle}
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="w-6 shrink-0 tabular-nums text-sm font-semibold text-[var(--muted)]">
                    #{row.rank}
                  </span>
                  <div className="min-w-0">
                    <Link
                      to={`/u/${encodeURIComponent(row.member.handle)}`}
                      className="font-medium text-[var(--text)] hover:underline"
                    >
                      {row.member.name}
                    </Link>
                    <p className="text-xs text-[var(--muted)]">
                      {row.member.handle} · {row.member.year}
                    </p>
                  </div>
                </div>

                <div className="flex flex-1 flex-wrap items-center justify-end gap-4">
                  <BalloonRow
                    balloons={row.week.balloons}
                    memberName={row.member.name}
                    animateRise
                    rowOffset={idx}
                  />
                  <span className="min-w-[4.5rem] text-right tabular-nums text-sm font-semibold text-[var(--text)]">
                    {row.points} pts
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="border-t border-[var(--line)] pt-3">
          <Link to="/board" className="text-sm font-medium text-[var(--text)] hover:underline">
            View full scoreboard
          </Link>
        </div>
      </section>
    </PageIntro>
  );
}
