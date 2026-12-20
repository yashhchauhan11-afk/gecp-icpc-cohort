import { Link } from 'react-router-dom';
import { PageIntro } from '../components/PageIntro';
import type { MemberRecord } from '../lib/data';
import { useCohortData } from '../lib/useCohortData';

function sanitizePlainText(raw: string, maxLength: number): string {
  const cleaned = raw.replace(/[\r\n\t]+/g, ' ').replace(/[\x00-\x1f\x7f]/g, '').trim();
  if (cleaned.length > maxLength) {
    return cleaned.slice(0, maxLength).trimEnd();
  }
  return cleaned;
}

export function SquadsPage() {
  const { data, loading, error } = useCohortData();

  const verifiedByHandle = new Map<string, MemberRecord>();
  for (const member of data?.members ?? []) {
    if (member.verified) {
      verifiedByHandle.set(member.handle.toLowerCase(), member);
    }
  }

  const visibleSquads = (data?.squads ?? [])
    .map((squad) => {
      const verifiedMembers = squad.handles
        .map((h) => verifiedByHandle.get(h.trim().toLowerCase()))
        .filter((m): m is MemberRecord => Boolean(m));
      return {
        id: squad.id,
        verifiedMembers,
        seeking: sanitizePlainText(squad.seeking, 120),
        practiceDays: sanitizePlainText(squad.practiceDays, 120),
        message: sanitizePlainText(squad.message, 200),
      };
    })
    .filter((squad) => squad.verifiedMembers.length > 0);

  return (
    <PageIntro
      title="Squads"
      description="Find three-person ICPC teammates or check open practice groups from approved cohort listings."
    >
      <div className="flex flex-wrap items-center gap-3">
        <Link to="/trial-sprint" className="btn-secondary">
          Seven-day trial sprint
        </Link>
        <Link to="/join" className="btn-secondary">
          Join the cohort
        </Link>
      </div>

      {loading && <p className="text-sm text-[var(--muted)]">Loading squads…</p>}

      {!loading && error && (
        <p role="alert" className="text-sm text-[var(--muted)]">
          {error} Refresh the page to try again.
        </p>
      )}

      {!loading && !error && visibleSquads.length === 0 && (
        <div className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5 space-y-3">
          <p className="max-w-[75ch] text-sm text-[var(--muted)]">
            No approved squads are listed yet. Verify your Codeforces handle first, or try the seven-day trial sprint with classmates before registering a team.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link to="/trial-sprint" className="btn-primary">
              Start trial sprint
            </Link>
            <Link to="/join" className="btn-secondary">
              Join the cohort
            </Link>
          </div>
        </div>
      )}

      {!loading && !error && visibleSquads.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2">
          {visibleSquads.map((squad) => (
            <article
              key={squad.id}
              className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {squad.verifiedMembers.map((member) => (
                    <Link
                      key={member.handle}
                      to={`/u/${encodeURIComponent(member.handle)}`}
                      className="rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 text-xs font-medium text-[var(--text)] hover:border-[var(--muted)]"
                    >
                      {member.handle}
                    </Link>
                  ))}
                </div>
                {squad.practiceDays && (
                  <span className="text-xs text-[var(--muted)]">{squad.practiceDays}</span>
                )}
              </div>

              {squad.seeking && (
                <p className="text-xs text-[var(--muted)]">
                  Seeking:{' '}
                  <span className="rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-2 py-0.5 text-[var(--text)]">
                    {squad.seeking}
                  </span>
                </p>
              )}

              {squad.message && (
                <p className="max-w-[75ch] text-sm leading-relaxed text-[var(--muted)]">
                  {squad.message}
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </PageIntro>
  );
}
