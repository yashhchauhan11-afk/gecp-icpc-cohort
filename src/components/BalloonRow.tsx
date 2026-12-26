import type { CSSProperties } from 'react';
import {
  BALLOON_BANDS,
  describeBalloons,
  formatBalloonCountBadge,
  groupBalloons,
} from '../lib/balloons';

interface BalloonGlyphProps {
  color: string;
  className?: string;
  style?: CSSProperties;
}

export function BalloonGlyph({ color, className = 'shrink-0', style }: BalloonGlyphProps) {
  return (
    <svg
      aria-hidden="true"
      width="14"
      height="18"
      viewBox="0 0 14 18"
      className={className}
      style={style}
    >
      <ellipse cx="7" cy="6.5" rx="5.5" ry="6.2" fill={color} />
      <path d="M7 12.7 L5.8 14.3 L8.2 14.3 Z" fill={color} />
      <path
        d="M7 14.3 Q6.2 16 7.4 17.5"
        fill="none"
        stroke="var(--muted)"
        strokeWidth="1"
        strokeLinecap="round"
      />
    </svg>
  );
}

interface BalloonRowProps {
  balloons: number[];
  memberName: string;
  animateRise?: boolean;
  rowOffset?: number;
}

export function BalloonRow({
  balloons,
  memberName,
  animateRise = false,
  rowOffset = 0,
}: BalloonRowProps) {
  const groups = groupBalloons(balloons);
  const summary = describeBalloons(balloons);

  return (
    <div className="flex flex-nowrap items-center justify-end gap-1.5">
      <span className="sr-only">
        {memberName}: {summary}
      </span>
      {groups.length === 0 ? (
        <span aria-hidden="true" className="text-xs text-[var(--muted)]">
          —
        </span>
      ) : (
        groups.map(({ band: bandIndex, count }, idx) => {
          const band = BALLOON_BANDS[bandIndex] ?? BALLOON_BANDS[0];
          const delayMs = animateRise ? Math.min(rowOffset * 40 + idx * 18, 180) : 0;
          return (
            <span
              key={bandIndex}
              aria-hidden="true"
              className="inline-flex shrink-0 items-center gap-0.5"
            >
              <BalloonGlyph
                color={band.color}
                className={animateRise ? 'balloon-rise shrink-0' : 'shrink-0'}
                style={animateRise ? { animationDelay: `${delayMs}ms` } : undefined}
              />
              {count >= 2 && (
                <span className="text-xs font-medium tabular-nums leading-none text-[var(--text)]">
                  {formatBalloonCountBadge(count)}
                </span>
              )}
            </span>
          );
        })
      )}
    </div>
  );
}
