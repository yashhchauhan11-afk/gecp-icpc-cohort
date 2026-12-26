import { BALLOON_BANDS } from '../lib/balloons';

export function BalloonLegend() {
  return (
    <div aria-label="Balloon rating bands" className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--muted)]">
        {BALLOON_BANDS.map((band) => (
          <span key={band.index} className="inline-flex items-center gap-1.5 tabular-nums">
            <span
              aria-hidden="true"
              className="inline-block h-3 w-3 rounded-full"
              style={{ backgroundColor: band.color }}
            />
            {band.label}
          </span>
        ))}
      </div>
      <p className="text-xs text-[var(--muted)]">×N means N problems in that colour.</p>
    </div>
  );
}
