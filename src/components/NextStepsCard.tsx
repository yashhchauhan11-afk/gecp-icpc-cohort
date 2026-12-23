import { Link } from 'react-router-dom';
import type { MemberRecord } from '../lib/data';
import { RATED_PROBLEMSET_URL } from '../lib/links';

interface NextStepsCardProps {
  member: MemberRecord;
  onForget: () => void;
}

export function NextStepsCard({ member, onForget }: NextStepsCardProps) {
  const onBoard = member.verified === true;
  const hasBalloon = member.weeks.some((w) => w.solves > 0);
  const hasContest = member.weeks.some((w) => w.contests > 0);
  const hasUpsolve = member.weeks.some((w) => w.upsolves > 0);
  const allDone = onBoard && hasBalloon && hasContest && hasUpsolve;

  const items = [
    {
      label: 'On the board',
      done: onBoard,
      action: null,
    },
    {
      label: 'First balloon',
      done: hasBalloon,
      action: (
        <a
          href={RATED_PROBLEMSET_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-[var(--text)] underline decoration-[var(--muted)] underline-offset-4 hover:text-[var(--focus)]"
        >
          rated problems<span className="sr-only"> (opens in a new tab)</span>
        </a>
      ),
    },
    {
      label: 'Played a contest',
      done: hasContest,
      action: (
        <Link
          to="/contests"
          className="font-medium text-[var(--text)] underline decoration-[var(--muted)] underline-offset-4 hover:text-[var(--focus)]"
        >
          contests
        </Link>
      ),
    },
    {
      label: 'First upsolve',
      done: hasUpsolve,
      action: (
        <Link
          to="/contests"
          className="font-medium text-[var(--text)] underline decoration-[var(--muted)] underline-offset-4 hover:text-[var(--focus)]"
        >
          contests
        </Link>
      ),
    },
  ];

  return (
    <section
      aria-label="Your next steps"
      className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="space-y-0.5">
          <h2 className="font-heading text-lg font-semibold text-[var(--text)]">
            Your next steps
          </h2>
          <p className="text-xs text-[var(--muted)]">
            {member.name} ({member.handle})
          </p>
        </div>

        <p className="text-xs text-[var(--muted)]">
          Not you?{' '}
          <button
            type="button"
            onClick={onForget}
            className="cursor-pointer rounded-[4px] font-medium text-[var(--text)] underline decoration-[var(--muted)] underline-offset-4 hover:text-[var(--focus)]"
          >
            Forget me
          </button>
        </p>
      </div>

      {allDone ? (
        <p className="max-w-[75ch] text-sm font-medium text-[var(--text)]">
          You are on a roll. Keep practising every week.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--line)] rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-4">
          {items.map((item) => (
            <li
              key={item.label}
              className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
            >
              <span className="flex items-center gap-2.5 text-[var(--text)]">
                <span
                  aria-hidden="true"
                  className="inline-flex h-5 w-5 items-center justify-center rounded-[4px] border border-[var(--line)] bg-[var(--surface)] text-xs font-bold text-[var(--text)]"
                >
                  {item.done ? '✓' : ''}
                </span>
                <span>{item.label}</span>
                <span className="sr-only">{item.done ? ' (done)' : ' (not done yet)'}</span>
              </span>
              {!item.done && item.action && <span className="text-xs">{item.action}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
