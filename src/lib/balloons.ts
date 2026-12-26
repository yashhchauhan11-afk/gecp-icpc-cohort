export const BALLOON_BANDS = [
  { index: 0, label: '800', speechLabel: '800', color: 'var(--balloon-0)' },
  { index: 1, label: '900–1000', speechLabel: '900 to 1000', color: 'var(--balloon-1)' },
  { index: 2, label: '1100–1200', speechLabel: '1100 to 1200', color: 'var(--balloon-2)' },
  { index: 3, label: '1300–1400', speechLabel: '1300 to 1400', color: 'var(--balloon-3)' },
  { index: 4, label: '1500–1700', speechLabel: '1500 to 1700', color: 'var(--balloon-4)' },
  { index: 5, label: '1800+', speechLabel: '1800+', color: 'var(--balloon-5)' },
] as const;

export interface BalloonGroup {
  band: number;
  count: number;
}

/** Group problem rating bands into ascending band order (0..5), skipping zero counts. */
export function groupBalloons(bands: number[]): BalloonGroup[] {
  const counts = [0, 0, 0, 0, 0, 0];
  for (const band of bands) {
    if (Number.isInteger(band) && band >= 0 && band <= 5) {
      counts[band] += 1;
    }
  }
  const grouped: BalloonGroup[] = [];
  for (let band = 0; band <= 5; band += 1) {
    if (counts[band] > 0) {
      grouped.push({ band, count: counts[band] });
    }
  }
  return grouped;
}

/** Format grouped count badge when count >= 2, capping counts above 99 at ×99+. */
export function formatBalloonCountBadge(count: number): string {
  return count > 99 ? '×99+' : `×${count}`;
}

export function describeBalloons(balloons: number[]): string {
  const groups = groupBalloons(balloons);
  if (groups.length === 0) {
    return 'No quality solves this week.';
  }
  const parts = groups.map(({ band, count }, idx) => {
    const info = BALLOON_BANDS[band] ?? BALLOON_BANDS[0];
    if (idx === 0) {
      const noun = count === 1 ? 'problem' : 'problems';
      return `${count} ${noun} rated ${info.speechLabel}`;
    }
    return `${count} rated ${info.speechLabel}`;
  });
  return `${parts.join(', ')}.`;
}
