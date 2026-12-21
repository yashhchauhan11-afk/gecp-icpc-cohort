import { Link } from 'react-router-dom';
import { PageIntro } from '../components/PageIntro';
import { SEASON_CONFIG } from '../lib/data';
import { isSafeHttpUrl } from '../lib/url';

export function ConductPage() {
  const reportUrl = SEASON_CONFIG.forms?.report?.trim() ?? '';
  const showReport = isSafeHttpUrl(reportUrl);

  return (
    <PageIntro
      title="Code of conduct"
      description="Expected behaviour in the GECP ICPC practice cohort and how to report a concern."
    >
      <div className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4">
        <ul className="max-w-[75ch] list-disc space-y-2.5 pl-5 text-sm leading-relaxed text-[var(--muted)]">
          <li>
            <strong className="font-semibold text-[var(--text)]">Be respectful:</strong> give constructive feedback in practice rooms, contests, and team discussions.
          </li>
          <li>
            <strong className="font-semibold text-[var(--text)]">Protect privacy:</strong> never share another student’s phone number, email address, or personal details in public sheets or chats.
          </li>
          <li>
            <strong className="font-semibold text-[var(--text)]">No pressure to join:</strong> joining the cohort or forming a squad is voluntary, and anyone can pause or leave at any time.
          </li>
          <li>
            <strong className="font-semibold text-[var(--text)]">Honest practice:</strong> Do not submit AI-written code or AI algorithms for scored practice or contests. You may ask AI to explain concepts after trying first. Read the{' '}
            <Link
              to="/selection#honest-practice"
              className="text-[var(--text)] underline underline-offset-2 hover:text-[var(--muted)]"
            >
              honest practice rules
            </Link>
            .
          </li>
          <li>
            <strong className="font-semibold text-[var(--text)]">Report a concern:</strong> if someone experiences harassment, unwanted sharing of private information, or unfair behaviour, report it using the form below or speak directly to the cohort organiser.
          </li>
        </ul>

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
          <Link to="/privacy" className="btn-secondary">
            Read privacy policy
          </Link>
        </div>
      </div>
    </PageIntro>
  );
}
