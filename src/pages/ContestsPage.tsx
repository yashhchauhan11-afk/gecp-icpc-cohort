import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import contestsData from '../../content/contests.json';
import { PageIntro } from '../components/PageIntro';
import { SEASON_CONFIG } from '../lib/data';
import { formatShortDate, getNextWeeklyContest } from '../lib/ist';
import { isSafeHttpUrl } from '../lib/url';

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

const CONTESTS_CONTENT = contestsData as {
  groupNote?: string;
  pastContests: PastContest[];
};

function padTwo(value: number): string {
  return String(value).padStart(2, '0');
}

export function ContestsPage() {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const weekly = SEASON_CONFIG.weeklyContest;
  const countdown = getNextWeeklyContest(weekly, now);
  const rawLink = (weekly?.link ?? '').trim();
  const hasLink = isSafeHttpUrl(rawLink);
  const isTemporaryGyms = rawLink === 'https://codeforces.com/gyms';

  return (
    <PageIntro
      title="Weekly contests"
      description="Schedule for the weekly cohort round, Codeforces group link, and past upsolve sets."
    >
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

        <div className="flex flex-wrap items-center gap-3">
          {hasLink && (
            <a
              href={rawLink}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary"
            >
              {isTemporaryGyms ? 'Open Codeforces gyms' : 'Open Codeforces group'}
            </a>
          )}
          <Link to="/roadmap" className="btn-secondary">
            Practice roadmap
          </Link>
        </div>

        {(isTemporaryGyms || !hasLink) && CONTESTS_CONTENT.groupNote && (
          <p className="max-w-[75ch] rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--muted)]">
            {CONTESTS_CONTENT.groupNote}
          </p>
        )}
      </section>

      <section
        aria-label="Past contests and upsolves"
        className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4"
      >
        <h2 className="font-heading text-lg font-semibold text-[var(--text)]">
          Past contests and upsolve lists
        </h2>

        {CONTESTS_CONTENT.pastContests.length === 0 ? (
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
            {CONTESTS_CONTENT.pastContests.map((contest) => (
              <article key={contest.id} className="space-y-3 py-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-heading text-base font-semibold text-[var(--text)]">
                    {contest.title}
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
