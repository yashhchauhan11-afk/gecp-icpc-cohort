import { Link } from 'react-router-dom';
import { PageIntro } from '../components/PageIntro';

const BALLOON_BANDS = [
  { label: '800', color: 'var(--balloon-0)' },
  { label: '900–1000', color: 'var(--balloon-1)' },
  { label: '1100–1200', color: 'var(--balloon-2)' },
  { label: '1300–1400', color: 'var(--balloon-3)' },
  { label: '1500–1700', color: 'var(--balloon-4)' },
  { label: '1800+', color: 'var(--balloon-5)' },
] as const;

export function HomePage() {
  return (
    <PageIntro
      title="GECP ICPC practice room"
      description="Track weekly Codeforces practice, prepare for ICPC regionals, and find teammates for the July 2027 team selection."
    >
      <div className="flex flex-wrap items-center gap-3">
        <Link to="/join" className="btn-primary">
          Join the cohort
        </Link>
        <Link to="/board" className="btn-secondary">
          Open the board
        </Link>
      </div>

      <div className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-heading text-lg font-semibold text-[var(--text)]">
            This week’s balloon board
          </h2>
          <span className="tabular-nums text-xs text-[var(--muted)]">
            Season: 2027-01-01 to 2027-06-30
          </span>
        </div>
        <p className="max-w-[75ch] text-sm text-[var(--muted)]">
          Verified cohort members and their weekly balloons will appear here once the Codeforces sync runs.
        </p>
        <div
          aria-label="Balloon rating bands"
          className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--line)] pt-3 text-xs text-[var(--muted)]"
        >
          {BALLOON_BANDS.map((band) => (
            <span key={band.label} className="inline-flex items-center gap-1.5 tabular-nums">
              <span
                aria-hidden="true"
                className="inline-block h-3 w-3 rounded-full"
                style={{ backgroundColor: band.color }}
              />
              {band.label}
            </span>
          ))}
        </div>
      </div>
    </PageIntro>
  );
}
