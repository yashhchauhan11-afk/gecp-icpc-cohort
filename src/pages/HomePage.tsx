import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BalloonLegend } from '../components/BalloonLegend';
import { BalloonRow } from '../components/BalloonRow';
import { DataErrorNotice } from '../components/DataErrorNotice';
import { ExampleBoardPanel } from '../components/ExampleBoardPanel';
import { GetBalloonsPanel } from '../components/GetBalloonsPanel';
import { NextStepsCard } from '../components/NextStepsCard';
import { PageIntro } from '../components/PageIntro';
import { useBalloonTipHidden } from '../lib/balloonTip';
import { useRegisteredMember } from '../lib/useRegisteredMember';
import {
  getMemberWeek,
  getNewestMembers,
  rankWeeklyMembers,
  SEASON_CONFIG,
} from '../lib/data';
import {
  formatShortDate,
  getCurrentIstWeekStart,
  getNextWeeklyContest,
  getSeasonSelectionMonthLabel,
} from '../lib/ist';
import { useCohortData } from '../lib/useCohortData';

function padTwo(value: number): string {
  return String(value).padStart(2, '0');
}

export function HomePage() {
  const cohortState = useCohortData();
  const { data, loading, error, retry } = cohortState;
  const [now, setNow] = useState<Date>(() => new Date());
  const [balloonTipHidden, setBalloonTipHidden] = useBalloonTipHidden();
  const {
    isPendingCheck,
    isRegisteredHere,
    member: rememberedMember,
    forget: forgetRememberedMember,
  } = useRegisteredMember(cohortState);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const currentWeekStart = getCurrentIstWeekStart(now);
  const countdown = getNextWeeklyContest(SEASON_CONFIG.weeklyContest, now);
  const verifiedMembers = data ? data.members.filter((m) => m.verified) : [];
  const joinedCount = verifiedMembers.length;
  const weeklySolvesTotal = verifiedMembers.reduce(
    (sum, member) => sum + getMemberWeek(member, currentWeekStart).solves,
    0,
  );
  const topFive = data ? rankWeeklyMembers(verifiedMembers, currentWeekStart, 1).slice(0, 5) : [];
  const newestMembers = joinedCount > 0 ? getNewestMembers(verifiedMembers, 5) : [];
  const exampleUntil = SEASON_CONFIG.earlyBoard?.exampleUntilMembers ?? 5;
  const foundingCount = SEASON_CONFIG.earlyBoard?.foundingBadgeCount ?? 15;
  const showExampleBoard = Boolean(!loading && !error && data && joinedCount < exampleUntil);

  return (
    <PageIntro
      title="GECP ICPC practice room"
      documentTitle="Home"
      description={`Track weekly Codeforces practice, prepare for ICPC regionals, and find teammates for the ${getSeasonSelectionMonthLabel(SEASON_CONFIG.end)} team selection.`}
    >
      <div className="flex flex-wrap items-center gap-3">
        {isPendingCheck ? (
          <span
            aria-hidden="true"
            data-testid="hero-primary-placeholder"
            className="btn-primary invisible select-none"
          >
            My profile
          </span>
        ) : isRegisteredHere && rememberedMember ? (
          <Link
            to={`/u/${encodeURIComponent(rememberedMember.handle)}`}
            className="btn-primary"
          >
            My profile
          </Link>
        ) : (
          <Link to="/join" className="btn-primary">
            Join the cohort
          </Link>
        )}
        <Link to="/board" className="btn-secondary">
          Open the board
        </Link>
        <Link to="/selection" className="btn-secondary">
          How selection works
        </Link>
        {!isPendingCheck && !isRegisteredHere && (
          <Link to="/start" className="btn-secondary">
            New here? Start here
          </Link>
        )}
      </div>

      {!loading && !error && (joinedCount > 0 || weeklySolvesTotal > 0) && (
        <div
          aria-label="Cohort counters"
          className="flex flex-wrap items-center gap-3 text-xs font-medium text-[var(--muted)]"
        >
          {joinedCount > 0 && (
            <span className="rounded-[4px] border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 tabular-nums text-[var(--text)]">
              {joinedCount} {joinedCount === 1 ? 'member' : 'members'} joined
            </span>
          )}
          {weeklySolvesTotal > 0 && (
            <span className="rounded-[4px] border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 tabular-nums text-[var(--text)]">
              {weeklySolvesTotal} quality {weeklySolvesTotal === 1 ? 'solve' : 'solves'} this week
            </span>
          )}
        </div>
      )}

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

      {!balloonTipHidden && (
        <GetBalloonsPanel onHide={() => setBalloonTipHidden(true)} />
      )}

      {rememberedMember && (
        <NextStepsCard member={rememberedMember} onForget={forgetRememberedMember} />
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

        {!loading && !error && joinedCount === 0 && (
          <div className="rounded-[4px] border border-[var(--line)] bg-[var(--bg)] p-4 space-y-3">
            <p className="max-w-[75ch] text-sm text-[var(--muted)]">
              No one is on the board yet. Be the first name here. The first {foundingCount} members get a Founding member badge.
            </p>
            {!isPendingCheck && !isRegisteredHere && (
              <div>
                <Link to="/join" className="btn-primary">
                  Join the cohort
                </Link>
              </div>
            )}
          </div>
        )}

        {!loading && !error && topFive.length > 0 && (
          <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
            {topFive.map((row, idx) => (
              <div
                key={row.member.handle}
                className="flex flex-col gap-2 py-3 min-[480px]:flex-row min-[480px]:items-center min-[480px]:justify-between min-[480px]:gap-4"
              >
                <div className="flex min-w-0 items-center justify-between gap-3">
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
                  <span className="shrink-0 tabular-nums text-sm font-semibold text-[var(--text)] min-[480px]:hidden">
                    {row.points} pts
                  </span>
                </div>

                <div className="flex items-center justify-end gap-4">
                  <BalloonRow
                    balloons={row.week.balloons}
                    memberName={row.member.name}
                    animateRise
                    rowOffset={idx}
                  />
                  <span className="hidden min-w-[4.5rem] text-right tabular-nums text-sm font-semibold text-[var(--text)] min-[480px]:inline">
                    {row.points} pts
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        {!loading && !error && joinedCount > 0 && topFive.length < 5 && (
          <div
            aria-label="Newest members"
            className="space-y-3 border-t border-[var(--line)] pt-4"
          >
            <h3 className="font-heading text-base font-semibold text-[var(--text)]">
              Newest members
            </h3>
            <ul className="divide-y divide-[var(--line)] rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-4">
              {newestMembers.map((member) => (
                <li
                  key={member.handle}
                  className="flex flex-wrap items-baseline justify-between gap-2 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/u/${encodeURIComponent(member.handle)}`}
                      className="font-medium text-[var(--text)] hover:underline"
                    >
                      {member.name}
                    </Link>
                    <span className="ml-2 text-xs text-[var(--muted)]">
                      {member.handle}
                    </span>
                  </div>
                  <span className="text-xs text-[var(--muted)]">{member.year}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="border-t border-[var(--line)] pt-3">
          <Link to="/board" className="text-sm font-medium text-[var(--text)] hover:underline">
            View full scoreboard
          </Link>
        </div>
      </section>

      {showExampleBoard && (
        <ExampleBoardPanel hideJoinCta={isPendingCheck || isRegisteredHere} />
      )}
    </PageIntro>
  );
}
