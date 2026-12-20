import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { DataErrorNotice } from '../components/DataErrorNotice';
import { PageIntro } from '../components/PageIntro';
import { SEASON_CONFIG } from '../lib/data';
import { isSafeHttpUrl } from '../lib/url';
import { useCohortData } from '../lib/useCohortData';

function cleanHandleInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return '';
  }
  const match = /codeforces\.com\/profile\/([^/?#\s]+)/i.exec(trimmed);
  const extracted = match ? match[1] : trimmed;
  return extracted.replace(/[\s@]+/g, '').toLowerCase();
}

export function JoinPage() {
  const { data, loading, error, retry } = useCohortData();
  const [handleInput, setHandleInput] = useState('');
  const [checkedHandle, setCheckedHandle] = useState<string | null>(null);

  const joinUrl = SEASON_CONFIG.forms?.joinUrl?.trim() ?? '';
  const hasJoinUrl = isSafeHttpUrl(joinUrl);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleaned = cleanHandleInput(handleInput);
    setCheckedHandle(cleaned || '');
  };

  const matchedMember =
    checkedHandle && data
      ? data.members.find((m) => m.handle.toLowerCase() === checkedHandle) ?? null
      : null;

  const isFailedHandle =
    checkedHandle && data
      ? data.meta.failedHandles.some((h) => h.toLowerCase() === checkedHandle)
      : false;

  return (
    <PageIntro
      title="Join the cohort"
      description="Follow three steps to join the GECP ICPC practice cohort and verify your Codeforces handle."
    >
      <div>
        <Link
          to="/selection"
          className="text-sm font-medium text-[var(--text)] underline underline-offset-2 hover:text-[var(--muted)]"
        >
          How selection works
        </Link>
      </div>

      <div className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5 space-y-5">
        <ol className="space-y-5">
          <li className="space-y-2 border-b border-[var(--line)] pb-5">
            <h2 className="font-heading text-lg font-semibold text-[var(--text)]">
              1. Fill the registration form
            </h2>
            <p className="max-w-[75ch] text-sm text-[var(--muted)]">
              The form collects only your name, academic year, Codeforces handle, and consent. Never phone numbers or email addresses.
            </p>
            <div>
              {hasJoinUrl ? (
                <a
                  href={joinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary"
                >
                  Open registration form
                </a>
              ) : (
                <p className="text-xs text-[var(--muted)]">
                  Registration form link is not configured yet. Check back soon or contact the cohort coordinator.
                </p>
              )}
            </div>
          </li>

          <li className="space-y-2 border-b border-[var(--line)] pb-5">
            <h2 className="font-heading text-lg font-semibold text-[var(--text)]">
              2. Set your Codeforces Organization to GECP-ICPC
            </h2>
            <p className="max-w-[75ch] text-sm text-[var(--muted)]">
              Open your Codeforces profile settings and set your Organization field to{' '}
              <code className="rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-1.5 py-0.5 text-xs text-[var(--text)]">
                GECP-ICPC
              </code>
              . Only the account owner can edit this, which proves handle ownership. Once verified, you never need to keep it set.
            </p>
          </li>

          <li className="space-y-2">
            <h2 className="font-heading text-lg font-semibold text-[var(--text)]">
              3. Check your status after the next sync
            </h2>
            <p className="max-w-[75ch] text-sm text-[var(--muted)]">
              The cohort data refreshes automatically every 6 hours. Enter your Codeforces handle below to check whether your account is verified and listed.
            </p>
          </li>
        </ol>
      </div>

      <section
        aria-label="Check my status"
        className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4"
      >
        <h2 className="font-heading text-lg font-semibold text-[var(--text)]">
          Check my status
        </h2>

        <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3">
          <div className="min-w-[14rem] flex-1 max-w-sm space-y-1.5">
            <label htmlFor="check-handle-input" className="block text-xs font-medium text-[var(--muted)]">
              Codeforces handle
            </label>
            <input
              id="check-handle-input"
              type="text"
              value={handleInput}
              onChange={(e) => setHandleInput(e.target.value)}
              placeholder="e.g. YASHH7"
              className="w-full rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] placeholder:text-[var(--muted)]"
            />
          </div>
          <button type="submit" className="btn-primary cursor-pointer">
            Check my status
          </button>
        </form>

        {checkedHandle !== null && (
          <div
            aria-live="polite"
            className="rounded-[4px] border border-[var(--line)] bg-[var(--bg)] p-4 text-sm"
          >
            {checkedHandle === '' && (
              <p className="text-[var(--muted)]">
                Enter your Codeforces handle above (for example, <code className="text-[var(--text)]">YASHH7</code>) to check your verification status.
              </p>
            )}

            {checkedHandle !== '' && loading && (
              <p className="text-[var(--muted)]">Checking latest cohort data…</p>
            )}

            {checkedHandle !== '' && !loading && error && (
              <DataErrorNotice message={error} onRetry={retry} />
            )}

            {checkedHandle !== '' && !loading && !error && matchedMember && (
              <div className="space-y-2">
                <p className="font-medium text-[var(--text)]">
                  Verified: {matchedMember.name} ({matchedMember.handle})
                </p>
                <p className="text-xs text-[var(--muted)]">
                  {matchedMember.year} · Rating:{' '}
                  {matchedMember.rating !== null ? matchedMember.rating : 'Unrated'}
                  {matchedMember.verifiedOn ? ` · Verified on ${matchedMember.verifiedOn}` : ''}
                </p>
                <div>
                  <Link
                    to={`/u/${encodeURIComponent(matchedMember.handle)}`}
                    className="btn-secondary"
                  >
                    Open my profile
                  </Link>
                </div>
              </div>
            )}

            {checkedHandle !== '' && !loading && !error && !matchedMember && (
              <div className="space-y-1.5 text-[var(--muted)]">
                <p className="font-medium text-[var(--text)]">
                  Handle <code className="text-[var(--text)]">{checkedHandle}</code> is not listed yet.
                </p>
                <p className="max-w-[75ch] text-xs">
                  {isFailedHandle
                    ? 'This handle could not be fetched from Codeforces during the last sync. Double-check the spelling in your registration form and verify it exists on Codeforces.'
                    : 'Make sure you submitted the form with consent set to yes, set your Codeforces Organization to GECP-ICPC, and check again after the next 6-hour sync.'}
                </p>
              </div>
            )}
          </div>
        )}
      </section>
    </PageIntro>
  );
}
