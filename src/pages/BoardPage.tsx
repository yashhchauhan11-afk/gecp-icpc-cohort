import { useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { BalloonLegend } from '../components/BalloonLegend';
import { BalloonRow } from '../components/BalloonRow';
import { DataErrorNotice } from '../components/DataErrorNotice';
import { ExampleBoardPanel } from '../components/ExampleBoardPanel';
import { PageIntro } from '../components/PageIntro';
import {
  formatMockScore,
  getMemberWeek,
  rankSeasonMembers,
  rankWeeklyMembers,
  SEASON_CONFIG,
  type MemberRecord,
} from '../lib/data';
import {
  formatShortDate,
  getCurrentIstWeekStart,
  getCurrentSeasonWeekNumber,
} from '../lib/ist';
import { useRegisteredMember } from '../lib/useRegisteredMember';
import { useCohortData } from '../lib/useCohortData';

type BoardTab = 'week' | 'season';

function formatRating(rating: number | null | undefined): string {
  return rating === null || rating === undefined ? 'Unrated' : String(rating);
}

export function BoardPage() {
  const cohortState = useCohortData();
  const { data, loading, error, retry } = cohortState;
  const { isPendingCheck, isRegisteredHere } = useRegisteredMember(cohortState);
  const [activeTab, setActiveTab] = useState<BoardTab>('week');
  const [selectedYear, setSelectedYear] = useState<string>('all');

  const weekTabRef = useRef<HTMLButtonElement>(null);
  const seasonTabRef = useRef<HTMLButtonElement>(null);

  const currentWeekStart = getCurrentIstWeekStart();
  const seasonWeekProgress = getCurrentSeasonWeekNumber(SEASON_CONFIG.start, SEASON_CONFIG.end);
  const allMembers: MemberRecord[] = data?.members ?? [];
  const verifiedCount = allMembers.filter((m) => m.verified).length;
  const exampleUntil = SEASON_CONFIG.earlyBoard?.exampleUntilMembers ?? 5;
  const foundingCount = SEASON_CONFIG.earlyBoard?.foundingBadgeCount ?? 15;
  const showExampleBoard = Boolean(!loading && !error && data && verifiedCount < exampleUntil);

  const yearOptions = Array.from(
    new Set(allMembers.map((m) => m.year).filter((y) => y.trim().length > 0)),
  ).sort((a, b) => a.localeCompare(b));

  const filteredMembers =
    selectedYear === 'all'
      ? allMembers
      : allMembers.filter((m) => m.year === selectedYear);

  const weeklyRows = rankWeeklyMembers(filteredMembers, currentWeekStart, 0);
  const seasonRows = rankSeasonMembers(filteredMembers);

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, current: BoardTab) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      const next: BoardTab = current === 'week' ? 'season' : 'week';
      setActiveTab(next);
      (next === 'week' ? weekTabRef : seasonTabRef).current?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      setActiveTab('week');
      weekTabRef.current?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      setActiveTab('season');
      seasonTabRef.current?.focus();
    }
  };

  return (
    <PageIntro
      title="Scoreboard"
      description="Weekly league points and season selection scores across verified cohort members."
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Scoreboard view"
          className="inline-flex rounded-[4px] border border-[var(--line)] bg-[var(--surface)] p-1"
        >
          <button
            ref={weekTabRef}
            id="tab-week"
            type="button"
            role="tab"
            aria-selected={activeTab === 'week'}
            aria-controls="panel-week"
            tabIndex={activeTab === 'week' ? 0 : -1}
            onClick={() => setActiveTab('week')}
            onKeyDown={(e) => handleTabKeyDown(e, 'week')}
            className={[
              'rounded-[4px] px-3 py-1.5 text-sm font-medium cursor-pointer',
              activeTab === 'week'
                ? 'bg-[var(--bg)] text-[var(--text)] border border-[var(--line)]'
                : 'text-[var(--muted)] border border-transparent hover:text-[var(--text)]',
            ].join(' ')}
          >
            This week
          </button>
          <button
            ref={seasonTabRef}
            id="tab-season"
            type="button"
            role="tab"
            aria-selected={activeTab === 'season'}
            aria-controls="panel-season"
            tabIndex={activeTab === 'season' ? 0 : -1}
            onClick={() => setActiveTab('season')}
            onKeyDown={(e) => handleTabKeyDown(e, 'season')}
            className={[
              'rounded-[4px] px-3 py-1.5 text-sm font-medium cursor-pointer',
              activeTab === 'season'
                ? 'bg-[var(--bg)] text-[var(--text)] border border-[var(--line)]'
                : 'text-[var(--muted)] border border-transparent hover:text-[var(--text)]',
            ].join(' ')}
          >
            Season
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <Link
            to="/selection"
            className="text-sm font-medium text-[var(--text)] underline underline-offset-2 hover:text-[var(--muted)]"
          >
            How selection works
          </Link>

          <div className="flex items-center gap-2">
            <label htmlFor="board-year-filter" className="text-sm text-[var(--muted)]">
              Year
            </label>
            <select
              id="board-year-filter"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="rounded-[4px] border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-sm text-[var(--text)]"
            >
              <option value="all">All years</option>
              {yearOptions.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <BalloonLegend />
          <span className="tabular-nums text-xs text-[var(--muted)]">
            {activeTab === 'week'
              ? `Week of ${formatShortDate(currentWeekStart)} (IST)`
              : data
                ? `${SEASON_CONFIG.start} to ${SEASON_CONFIG.end} · Week ${seasonWeekProgress.weekNumber} of ${seasonWeekProgress.totalWeeks} (${data.season.weeksCounted} ${data.season.weeksCounted === 1 ? 'week' : 'weeks'} counted)`
                : `${SEASON_CONFIG.start} to ${SEASON_CONFIG.end}`}
          </span>
        </div>

        {data && !data.meta.syncOk && (
          <p className="rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--muted)]">
            Some Codeforces handles could not be refreshed on the last sync; showing last saved scores.
          </p>
        )}

        {loading && (
          <p className="text-sm text-[var(--muted)]">Loading scoreboard…</p>
        )}

        {!loading && error && <DataErrorNotice message={error} onRetry={retry} />}

        {!loading && !error && allMembers.length === 0 && (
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

        {!loading && !error && allMembers.length > 0 && filteredMembers.length === 0 && (
          <p className="text-sm text-[var(--muted)]">
            No verified members match this year filter. Select All years to view the full cohort.
          </p>
        )}

        {!loading && !error && filteredMembers.length > 0 && activeTab === 'week' && (
          <div id="panel-week" role="tabpanel" aria-labelledby="tab-week">
            <div className="hidden md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-y border-[var(--line)] text-xs text-[var(--muted)]">
                    <th scope="col" className="py-2.5 pr-3 font-medium">Rank</th>
                    <th scope="col" className="py-2.5 pr-4 font-medium">Member</th>
                    <th scope="col" className="py-2.5 pr-4 font-medium">Handle</th>
                    <th scope="col" className="py-2.5 pr-4 font-medium">Balloons</th>
                    <th scope="col" className="py-2.5 text-right font-medium">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {weeklyRows.map((row) => (
                    <tr key={row.member.handle}>
                      <td className="py-3 pr-3 tabular-nums font-semibold text-[var(--muted)]">
                        #{row.rank}
                      </td>
                      <td className="py-3 pr-4">
                        <Link
                          to={`/u/${encodeURIComponent(row.member.handle)}`}
                          className="font-medium text-[var(--text)] hover:underline"
                        >
                          {row.member.name}
                        </Link>
                        <span className="ml-2 text-xs text-[var(--muted)]">
                          {row.member.year} · {formatRating(row.member.rating)}
                        </span>
                        {row.member.badges.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {row.member.badges.map((badge) => (
                              <span
                                key={badge}
                                className="rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text)]"
                              >
                                {badge}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-[var(--muted)]">{row.member.handle}</td>
                      <td className="py-3 pr-4">
                        <BalloonRow
                          balloons={row.week.balloons}
                          memberName={row.member.name}
                        />
                      </td>
                      <td className="py-3 text-right tabular-nums font-semibold text-[var(--text)]">
                        {row.points}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-[var(--line)] border-t border-[var(--line)] md:hidden">
              {weeklyRows.map((row) => (
                <div key={row.member.handle} className="space-y-2 py-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="min-w-0">
                      <span className="mr-2 tabular-nums text-xs font-semibold text-[var(--muted)]">
                        #{row.rank}
                      </span>
                      <Link
                        to={`/u/${encodeURIComponent(row.member.handle)}`}
                        className="font-medium text-[var(--text)] hover:underline"
                      >
                        {row.member.name}
                      </Link>
                      <p className="text-xs text-[var(--muted)]">
                        {row.member.handle} · {row.member.year} · {formatRating(row.member.rating)}
                      </p>
                      {row.member.badges.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {row.member.badges.map((badge) => (
                            <span
                              key={badge}
                              className="rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text)]"
                            >
                              {badge}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <span className="shrink-0 tabular-nums text-sm font-semibold text-[var(--text)]">
                      {row.points} pts
                    </span>
                  </div>
                  <BalloonRow balloons={row.week.balloons} memberName={row.member.name} />
                </div>
              ))}
            </div>
          </div>
        )}

        {!loading && !error && filteredMembers.length > 0 && activeTab === 'season' && (
          <div id="panel-season" role="tabpanel" aria-labelledby="tab-season" className="space-y-3">
            {data && data.season.weeksCounted < 4 && (
              <p
                role="status"
                className="rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--muted)]"
              >
                Early season: scores can change a lot in the first weeks.
              </p>
            )}
            <p className="text-xs text-[var(--muted)]">— means not scored yet.</p>
            <div className="hidden md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-y border-[var(--line)] text-xs text-[var(--muted)]">
                    <th scope="col" className="py-2.5 pr-3 font-medium">Rank</th>
                    <th scope="col" className="py-2.5 pr-4 font-medium">Member</th>
                    <th scope="col" className="py-2.5 pr-4 font-medium">Handle</th>
                    <th scope="col" className="py-2.5 pr-4 font-medium">This week</th>
                    <th scope="col" className="py-2.5 pr-3 text-right font-medium">Consistency (40)</th>
                    <th scope="col" className="py-2.5 pr-3 text-right font-medium">Contests (25)</th>
                    <th scope="col" className="py-2.5 pr-3 text-right font-medium">Growth (20)</th>
                    <th scope="col" className="py-2.5 pr-3 text-right font-medium">Mock (15)</th>
                    <th scope="col" className="py-2.5 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {seasonRows.map(({ rank, member }) => {
                    const week = getMemberWeek(member, currentWeekStart);
                    return (
                      <tr key={member.handle}>
                        <td className="py-3 pr-3 tabular-nums font-semibold text-[var(--muted)]">
                          #{rank}
                        </td>
                        <td className="py-3 pr-4">
                          <Link
                            to={`/u/${encodeURIComponent(member.handle)}`}
                            className="font-medium text-[var(--text)] hover:underline"
                          >
                            {member.name}
                          </Link>
                          <span className="ml-2 text-xs text-[var(--muted)]">
                            {member.year} · {formatRating(member.rating)}
                          </span>
                          {member.badges.length > 0 && (
                            <div className="mt-1 flex flex-wrap gap-1.5">
                              {member.badges.map((badge) => (
                                <span
                                  key={badge}
                                  className="rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text)]"
                                >
                                  {badge}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-3 pr-4 text-[var(--muted)]">{member.handle}</td>
                        <td className="py-3 pr-4">
                          <BalloonRow balloons={week.balloons} memberName={member.name} />
                        </td>
                        <td className="py-3 pr-3 text-right tabular-nums text-[var(--muted)]">
                          {member.score.consistency.toFixed(1)}
                        </td>
                        <td className="py-3 pr-3 text-right tabular-nums text-[var(--muted)]">
                          {member.score.contests.toFixed(1)}
                        </td>
                        <td className="py-3 pr-3 text-right tabular-nums text-[var(--muted)]">
                          {member.score.growth.toFixed(1)}
                        </td>
                        <td className="py-3 pr-3 text-right tabular-nums text-[var(--muted)]">
                          {formatMockScore(member.score.mock)}
                        </td>
                        <td className="py-3 text-right tabular-nums font-semibold text-[var(--text)]">
                          {member.score.total.toFixed(1)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-[var(--line)] border-t border-[var(--line)] md:hidden">
              {seasonRows.map(({ rank, member }) => {
                const week = getMemberWeek(member, currentWeekStart);
                return (
                  <div key={member.handle} className="space-y-2.5 py-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="min-w-0">
                        <span className="mr-2 tabular-nums text-xs font-semibold text-[var(--muted)]">
                          #{rank}
                        </span>
                        <Link
                          to={`/u/${encodeURIComponent(member.handle)}`}
                          className="font-medium text-[var(--text)] hover:underline"
                        >
                          {member.name}
                        </Link>
                        <p className="text-xs text-[var(--muted)]">
                          {member.handle} · {member.year} · {formatRating(member.rating)}
                        </p>
                        {member.badges.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {member.badges.map((badge) => (
                              <span
                                key={badge}
                                className="rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text)]"
                              >
                                {badge}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <span className="shrink-0 tabular-nums text-sm font-semibold text-[var(--text)]">
                        {member.score.total.toFixed(1)} / 100
                      </span>
                    </div>

                    <BalloonRow balloons={week.balloons} memberName={member.name} />

                    <dl className="grid grid-cols-2 gap-2 text-xs tabular-nums text-[var(--muted)]">
                      <div className="flex justify-between rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-2 py-1">
                        <dt>Consistency</dt>
                        <dd className="text-[var(--text)]">{member.score.consistency.toFixed(1)}/40</dd>
                      </div>
                      <div className="flex justify-between rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-2 py-1">
                        <dt>Contests</dt>
                        <dd className="text-[var(--text)]">{member.score.contests.toFixed(1)}/25</dd>
                      </div>
                      <div className="flex justify-between rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-2 py-1">
                        <dt>Growth</dt>
                        <dd className="text-[var(--text)]">{member.score.growth.toFixed(1)}/20</dd>
                      </div>
                      <div className="flex justify-between rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-2 py-1">
                        <dt>Mock</dt>
                        <dd className="text-[var(--text)]">{formatMockScore(member.score.mock, true)}</dd>
                      </div>
                    </dl>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {showExampleBoard && (
        <ExampleBoardPanel hideJoinCta={isPendingCheck || isRegisteredHere} />
      )}
    </PageIntro>
  );
}
