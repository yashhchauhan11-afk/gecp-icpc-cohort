import { Link } from 'react-router-dom';
import { PageIntro } from '../components/PageIntro';
import { SEASON_CONFIG } from '../lib/data';
import { isSafeHttpUrl } from '../lib/url';

export function PrivacyPage() {
  const reportUrl = SEASON_CONFIG.forms?.report?.trim() ?? '';
  const showReport = isSafeHttpUrl(reportUrl);
  const repoPublic = SEASON_CONFIG.repoPublic !== false;

  return (
    <PageIntro
      title="Privacy"
      description="What is collected, what is shown publicly, and how to remove your details."
    >
      <div className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5 space-y-5">
        <section className="space-y-1.5">
          <h2 className="font-heading text-lg font-semibold text-[var(--text)]">
            What is shown
          </h2>
          <p className="max-w-[75ch] text-sm leading-relaxed text-[var(--muted)]">
            Name, year, Codeforces handle, join date, Founding member badge (for early members), and practice statistics for members who answered yes to consent.
          </p>
        </section>

        <section className="space-y-1.5 border-t border-[var(--line)] pt-4">
          <h2 className="font-heading text-lg font-semibold text-[var(--text)]">
            What is collected
          </h2>
          <p className="max-w-[75ch] text-sm leading-relaxed text-[var(--muted)]">
            Only name, year, handle and consent. Never phone or email.
          </p>
          <p className="max-w-[75ch] text-sm leading-relaxed text-[var(--muted)]">
            If you check your status, your handle may be remembered in this browser. It is never sent anywhere.
          </p>
        </section>

        <section className="space-y-2 border-t border-[var(--line)] pt-4">
          <h2 className="font-heading text-lg font-semibold text-[var(--text)]">
            How to leave
          </h2>
          <p className="max-w-[75ch] text-sm leading-relaxed text-[var(--muted)]">
            Use the report form and write &ldquo;remove me&rdquo; with your Codeforces handle, or tell the organiser. The organiser deletes the row and the next sync (which runs every 6 hours) removes you from the site.
          </p>
          {repoPublic && (
            <p className="max-w-[75ch] rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--muted)]">
              The code repository is public. Earlier copies of the published data may remain in its history after removal.
            </p>
          )}
        </section>

        <div className="flex flex-wrap items-center gap-3 border-t border-[var(--line)] pt-4">
          {showReport && (
            <a
              href={reportUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary"
            >
              Report a concern
            </a>
          )}
          <Link to="/conduct" className="btn-secondary">
            Code of conduct
          </Link>
        </div>
      </div>
    </PageIntro>
  );
}
