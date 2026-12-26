import { Link } from 'react-router-dom';
import { BALLOON_BANDS, formatBalloonCountBadge, groupBalloons } from '../lib/balloons';
import { BalloonGlyph } from './BalloonRow';

interface ExampleRow {
  label: string;
  points: number;
  balloons: number[];
}

const EXAMPLE_ROWS: readonly ExampleRow[] = [
  { label: 'Example A', points: 12, balloons: [0, 0, 0, 1, 1, 2] },
  { label: 'Example B', points: 9, balloons: [0, 1, 1, 2, 2, 3] },
  { label: 'Example C', points: 7, balloons: [0, 1, 1, 2] },
  { label: 'Example D', points: 4, balloons: [0, 0, 1] },
];

interface ExampleBoardPanelProps {
  hideJoinCta?: boolean;
}

export function ExampleBoardPanel({ hideJoinCta = false }: ExampleBoardPanelProps) {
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
          Illustrative preview showing four fictional rows labeled Example A through Example D with sample points and grouped balloons. These are not real cohort members.
        </p>
      </div>

      <div
        aria-hidden="true"
        className="divide-y divide-dashed divide-[var(--line)] border-t border-dashed border-[var(--line)]"
      >
        {EXAMPLE_ROWS.map((row) => {
          const groups = groupBalloons(row.balloons);
          return (
            <div
              key={row.label}
              className="flex flex-col gap-2 py-2.5 text-sm text-[var(--muted)] min-[480px]:flex-row min-[480px]:items-center min-[480px]:justify-between min-[480px]:gap-4"
            >
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5">
                  <span className="font-medium text-[var(--muted)]">{row.label}</span>
                  <span className="rounded-[4px] border border-[var(--line)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--muted)]">
                    Example
                  </span>
                </div>
                <span className="tabular-nums text-xs font-medium text-[var(--muted)] min-[480px]:hidden">
                  {row.points} pts
                </span>
              </div>

              <div className="flex flex-nowrap items-center justify-end gap-3">
                <div className="flex flex-nowrap items-center justify-end gap-1.5">
                  {groups.map(({ band: bandIndex, count }) => {
                    const band = BALLOON_BANDS[bandIndex] ?? BALLOON_BANDS[0];
                    return (
                      <span key={bandIndex} className="inline-flex shrink-0 items-center gap-0.5">
                        <BalloonGlyph color={band.color} />
                        {count >= 2 && (
                          <span className="text-xs font-medium tabular-nums leading-none text-[var(--text)]">
                            {formatBalloonCountBadge(count)}
                          </span>
                        )}
                      </span>
                    );
                  })}
                </div>
                <span className="hidden min-w-[4rem] text-right tabular-nums text-xs font-medium text-[var(--muted)] min-[480px]:inline">
                  {row.points} pts
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {!hideJoinCta && (
        <div>
          <Link to="/join" className="btn-primary">
            Join the cohort
          </Link>
        </div>
      )}
    </section>
  );
}
