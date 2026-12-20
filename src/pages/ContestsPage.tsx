import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageIntro } from '../components/PageIntro';
import { SEASON_CONFIG } from '../lib/data';
import { formatShortDate, getNextWeeklyContest, isWeekStartStale } from '../lib/ist';
import { isCodeforcesContestUrl, isSafeHttpUrl } from '../lib/url';

interface ThisWeekContest {
  name?: string;
  url?: string;
  note?: string;
  weekStart?: string;
}

interface UpsolveProblem {
  code: string;
  title: string;
  url: string;
  rating?: number;
}

interface PastContest {
  id: string;
  title: string;
  date: string;
  contestUrl?: string;
  upsolves: UpsolveProblem[];
}

interface ContestsPayload {
  thisWeek?: ThisWeekContest;
  pastContests?: PastContest[];
}

const EMPTY_CONTESTS: ContestsPayload = {
  thisWeek: {
    name: '',
    url: '',
    note: '',
    weekStart: '',
  },
  pastContests: [],
};

function sanitizePlainText(raw: string | undefined | null, maxLength: number): string {
  const cleaned = (raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .trim();
  if (cleaned.length > maxLength) {
    return cleaned.slice(0, maxLength).trimEnd();
  }
  return cleaned;
}

function padTwo(value: number): string {
  return String(value).padStart(2, '0');
}

export function ContestsPage() {
  const [now, setNow] = useState<Date>(() => new Date());
  const [contests, setContests] = useState<ContestsPayload>(EMPTY_CONTESTS);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/contests.json', { cache: 'no-cache' })
      .then((res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        return res.json() as Promise<ContestsPayload>;
      })
      .then((payload) => {
        if (active && payload && typeof payload === 'object') {
          setContests({
            thisWeek: payload.thisWeek ?? EMPTY_CONTESTS.thisWeek,
            pastContests: Array.isArray(payload.pastContests) ? payload.pastContests : [],
          });
        }
      })
      .catch(() => {
        if (active) {
          setContests(EMPTY_CONTESTS);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const weekly = SEASON_CONFIG.weeklyContest;
  const countdown = getNextWeeklyContest(weekly, now);

  const thisWeekName = sanitizePlainText(contests.thisWeek?.name, 80);
  const thisWeekUrl = (contests.thisWeek?.url ?? '').trim();
  const thisWeekNote = sanitizePlainText(contests.thisWeek?.note, 200);
  const thisWeekStart = (contests.thisWeek?.weekStart ?? '').trim();

  const hasValidThisWeek =
    thisWeekName.length > 0 &&
    isCodeforcesContestUrl(thisWeekUrl) &&
    !isWeekStartStale(thisWeekStart, now);

  const pastContests = contests.pastContests ?? [];

  return (
    <PageIntro
      title="Weekly contests"
      description="Schedule for the weekly cohort round, this week's virtual contest, and past upsolve sets."
    >
      <section
        aria-label="This week"
        className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5 space-y-3"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-heading text-lg font-semibold text-[var(--text)]">This week</h2>
          {hasValidThisWeek && thisWeekStart && (
            <span className="tabular-nums text-xs text-[var(--muted)]">
              Week of {formatShortDate(thisWeekStart)} (IST)
            </span>
          )}
        </div>

        {hasValidThisWeek ? (
          <div className="space-y-3">
            <p className="font-heading text-base font-semibold text-[var(--text)]">
              {thisWeekName}
            </p>
            {thisWeekNote && (
              <p className="max-w-[75ch] text-sm text-[var(--muted)]">{thisWeekNote}</p>
            )}
            <div>
              <a
                href={thisWeekUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary"
              >
                Open the contest
              </a>
            </div>
          </div>
        ) : (
          <p className="max-w-[75ch] text-sm text-[var(--muted)]">
            This week's round will be posted here before the weekly contest.
          </p>
        )}
      </section>

      <section
        aria-label="Weekly contest schedule"
        className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-heading text-lg font-semibold text-[var(--text)]">
              Weekly practice round
            </h2>
            {countdown ? (
              <p className="text-sm text-[var(--muted)]">{countdown.scheduleLabel}</p>
            ) : (
              <p className="text-sm text-[var(--muted)]">
                Weekly contest schedule will be posted here once configured.
              </p>
            )}
          </div>

          {countdown && (
            <div
              aria-label="Countdown to weekly contest"
              className="flex items-baseline gap-3 tabular-nums text-[var(--text)]"
            >
              <span className="text-xl font-bold">{countdown.days}d</span>
              <span className="text-xl font-bold">{padTwo(countdown.hours)}h</span>
              <span className="text-xl font-bold">{padTwo(countdown.minutes)}m</span>
              <span className="text-xl font-bold">{padTwo(countdown.seconds)}s</span>
            </div>
          )}
        </div>

        <p className="max-w-[75ch] text-sm text-[var(--muted)]">
          Each week we play a past round as a virtual participation: open the contest, choose Virtual participation, and solve for the full duration.
        </p>

        <div className="flex flex-wrap items-center gap-3">
          {countdown?.link && isSafeHttpUrl(countdown.link) && (
            <a
              href={countdown.link}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary"
            >
              Open Codeforces group
            </a>
          )}
          <Link to="/roadmap" className="btn-secondary">
            Practice roadmap
          </Link>
        </div>
      </section>

      <section
        aria-label="Past contests and upsolves"
        className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4"
      >
        <h2 className="font-heading text-lg font-semibold text-[var(--text)]">
          Past contests and upsolve lists
        </h2>

        {pastContests.length === 0 ? (
          <div className="rounded-[4px] border border-[var(--line)] bg-[var(--bg)] p-4 space-y-2">
            <p className="max-w-[75ch] text-sm text-[var(--muted)]">
              No past cohort contests have been logged yet. Upsolve problem lists will appear here after each Saturday round.
            </p>
            <div>
              <Link to="/roadmap" className="text-sm font-medium text-[var(--text)] hover:underline">
                Browse the 10-step roadmap
              </Link>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
            {pastContests.map((contest) => (
              <article key={contest.id} className="space-y-3 py-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-heading text-base font-semibold text-[var(--text)]">
                    {sanitizePlainText(contest.title, 120)}
                  </h3>
                  <span className="tabular-nums text-xs text-[var(--muted)]">
                    {formatShortDate(contest.date)}
                  </span>
                </div>

                {contest.contestUrl && isSafeHttpUrl(contest.contestUrl) && (
                  <div>
                    <a
                      href={contest.contestUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-[var(--text)] underline underline-offset-2 hover:text-[var(--muted)]"
                    >
                      Contest link
                    </a>
                  </div>
                )}

                {contest.upsolves.length > 0 && (
                  <ul className="flex flex-wrap gap-2">
                    {contest.upsolves
                      .filter((p) => isSafeHttpUrl(p.url))
                      .map((problem) => (
                        <li key={problem.url}>
                          <a
                            href={problem.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 text-xs text-[var(--text)] hover:border-[var(--muted)]"
                          >
                            <span className="font-semibold">{problem.code}</span>
                            <span>{problem.title}</span>
                            {problem.rating !== undefined && (
                              <span className="tabular-nums text-[var(--muted)]">
                                ({problem.rating})
                              </span>
                            )}
                          </a>
                        </li>
                      ))}
                  </ul>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </PageIntro>
  );
}
