import { Link } from 'react-router-dom';
import { BALLOON_BANDS } from '../lib/data';
import { BalloonGlyph } from './BalloonRow';

interface ExampleRow {
  label: string;
  points: number;
  balloons: number[];
}

const EXAMPLE_ROWS: readonly ExampleRow[] = [
  { label: 'Example A', points: 12, balloons: [0, 1, 2, 3, 4] },
  { label: 'Example B', points: 9, balloons: [1, 2, 2, 3] },
  { label: 'Example C', points: 7, balloons: [0, 1, 2] },
  { label: 'Example D', points: 4, balloons: [0, 1] },
];

export function ExampleBoardPanel() {
  return (
    <section
      aria-labelledby="example-board-heading"
      className="rounded-[10px] border border-dashed border-[var(--line)] bg-[var(--bg)] p-4 sm:p-5 space-y-4"
    >
      <div className="space-y-1">
        <h2
          id="example-board-heading"
          className="font-heading text-base font-semibold text-[var(--muted)]"
        >
          Example board (not real members)
        </h2>
        <p className="max-w-[75ch] text-sm text-[var(--muted)]">
          This is how the board looks once people join. Be the first real name here.
        </p>
        <p className="sr-only">
          Illustrative preview showing four fictional rows labeled Example A through Example D with sample points and balloons. These are not real cohort members.
        </p>
      </div>

      <div aria-hidden="true" className="divide-y divide-dashed divide-[var(--line)] border-t border-dashed border-[var(--line)]">
        {EXAMPLE_ROWS.map((row) => (
          <div
            key={row.label}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5 text-sm text-[var(--muted)]"
          >
            <div className="flex items-center gap-2.5">
              <span className="font-medium text-[var(--muted)]">{row.label}</span>
              <span className="rounded-[4px] border border-[var(--line)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--muted)]">
                Example
              </span>
            </div>

            <div className="flex flex-1 flex-wrap items-center justify-end gap-4">
              <div className="flex flex-wrap items-center gap-1.5">
                {row.balloons.map((bandIndex, idx) => {
                  const band = BALLOON_BANDS[bandIndex] ?? BALLOON_BANDS[0];
                  return <BalloonGlyph key={`${bandIndex}-${idx}`} color={band.color} />;
                })}
              </div>
              <span className="min-w-[4rem] text-right tabular-nums text-xs font-medium text-[var(--muted)]">
                {row.points} pts
              </span>
            </div>
          </div>
        ))}
      </div>

      <div>
        <Link to="/join" className="btn-primary">
          Join the cohort
        </Link>
      </div>
    </section>
  );
}
