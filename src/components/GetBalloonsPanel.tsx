import { Link } from 'react-router-dom';
import { BALLOON_BANDS } from '../lib/data';
import { RATED_PROBLEMSET_URL } from '../lib/links';
import { BalloonGlyph } from './BalloonRow';

interface GetBalloonsPanelProps {
  onHide?: () => void;
}

export const GET_BALLOONS_BODY =
  'Every rated problem you solve pops a balloon on the board. Start with the 800 to 1000 band. Your balloon appears after the next update, which runs every 6 hours.';

export const GET_BALLOONS_TIP =
  'Only problems with a number in the Difficulty column count. Up to 10 problems a week count.';

export function GetBalloonsPanel({ onHide }: GetBalloonsPanelProps) {
  return (
    <section
      aria-label="Get balloons"
      className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div aria-hidden="true" className="flex items-center gap-2">
          {BALLOON_BANDS.map((band) => (
            <BalloonGlyph key={band.index} color={band.color} />
          ))}
        </div>

        {onHide && (
          <button
            type="button"
            onClick={onHide}
            className="cursor-pointer rounded-[4px] text-xs font-medium text-[var(--muted)] underline decoration-[var(--line)] underline-offset-4 hover:text-[var(--text)]"
          >
            Hide this tip
          </button>
        )}
      </div>

      <div className="space-y-2">
        <h2 className="font-heading text-lg font-semibold text-[var(--text)]">
          Solve like crazy. Pop balloons.
        </h2>
        <p className="max-w-[75ch] text-sm leading-relaxed text-[var(--text)]">
          {GET_BALLOONS_BODY}
        </p>
        <p className="max-w-[75ch] text-sm text-[var(--muted)]">
          {GET_BALLOONS_TIP}
        </p>
        <p className="max-w-[75ch] text-xs text-[var(--muted)]">
          Already rated? Easier problems stop counting as you improve.{' '}
          <Link
            to="/selection#what-counts"
            className="font-medium text-[var(--text)] underline decoration-[var(--muted)] underline-offset-4 hover:text-[var(--focus)]"
          >
            See what counts
          </Link>
        </p>
      </div>

      <div>
        <a
          href={RATED_PROBLEMSET_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-primary w-full sm:w-auto"
        >
          Solve rated problems<span className="sr-only"> (opens in a new tab)</span>
        </a>
      </div>
    </section>
  );
}
