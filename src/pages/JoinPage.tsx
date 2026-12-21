import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import { BalloonGlyph } from '../components/BalloonRow';
import { DataErrorNotice } from '../components/DataErrorNotice';
import { PageIntro } from '../components/PageIntro';
import { SEASON_CONFIG } from '../lib/data';
import { parseHandleInput, type HandleParseResult } from '../lib/handle';
import { formatShortDateWithYear } from '../lib/ist';
import {
  CODEFORCES_ORGANIZATION,
  CODEFORCES_REGISTER_URL,
  CODEFORCES_SOCIAL_SETTINGS_URL,
} from '../lib/links';
import { isSafeHttpUrl } from '../lib/url';
import { useCohortData } from '../lib/useCohortData';

function selectElementText(element: HTMLElement | null): void {
  if (!element || typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }
  const selection = window.getSelection();
  if (!selection) {
    return;
  }
  const range = document.createRange();
  range.selectNodeContents(element);
  selection.removeAllRanges();
  selection.addRange(range);
}

export function JoinPage() {
  const { data, loading, error, retry } = useCohortData();
  const [handleInput, setHandleInput] = useState('');
  const [statusQuery, setStatusQuery] = useState<HandleParseResult | null>(null);
  const [copyFeedback, setCopyFeedback] = useState('');
  const step2HeadingRef = useRef<HTMLHeadingElement>(null);
  const orgCodeRef = useRef<HTMLElement>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const joinUrl = SEASON_CONFIG.forms?.joinUrl?.trim() ?? '';
  const hasJoinUrl = isSafeHttpUrl(joinUrl);
  const foundingCount = SEASON_CONFIG.earlyBoard?.foundingBadgeCount ?? 15;
  const foundingUntil = SEASON_CONFIG.earlyBoard?.foundingBadgeUntil ?? '2027-01-31';

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setStatusQuery(parseHandleInput(handleInput));
  };

  const handleSkipToStep2 = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    const target = step2HeadingRef.current;
    if (!target) {
      return;
    }
    target.scrollIntoView({ behavior: 'auto' });
    target.focus();
  };

  const handleCopyOrganization = async () => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }

    try {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
        throw new Error('Clipboard API unavailable');
      }
      await navigator.clipboard.writeText(CODEFORCES_ORGANIZATION);
      setCopyFeedback('Copied');
      copyTimerRef.current = window.setTimeout(() => {
        setCopyFeedback('');
        copyTimerRef.current = null;
      }, 3000);
    } catch {
      selectElementText(orgCodeRef.current);
      setCopyFeedback('Selected above. Press Ctrl+C to copy by hand.');
    }
  };

  const searchedHandle = statusQuery?.kind === 'handle' ? statusQuery.handle : '';
  const matchedMember =
    searchedHandle && data
      ? data.members.find((m) => m.handle.toLowerCase() === searchedHandle) ?? null
      : null;

  return (
    <PageIntro
      title="Join the cohort"
      description="Follow four steps to join the GECP ICPC practice cohort and verify your Codeforces handle."
    >
      <div>
        <Link
          to="/selection"
          className="text-sm font-medium text-[var(--text)] underline underline-offset-2 hover:text-[var(--muted)]"
        >
          How selection works
        </Link>
      </div>

      <section
        id="step-create-account"
        aria-labelledby="step-1-heading"
        className="rounded-[10px] border-2 border-[var(--balloon-1)] bg-[var(--surface)] p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
          <BalloonGlyph color="var(--balloon-1)" />
          <span>1. Create your Codeforces account (skip if you already have one)</span>
        </div>

        <h2
          id="step-1-heading"
          className="font-heading text-xl font-bold tracking-tight text-[var(--text)] sm:text-2xl"
        >
          No Codeforces account yet? Start here.
        </h2>

        <p className="max-w-[75ch] text-sm leading-relaxed text-[var(--muted)] sm:text-base">
          Codeforces is where our practice problems and contests live. Your solved problems are counted from your Codeforces account, so you need one first.
        </p>

        <div className="flex flex-col items-start gap-2.5">
          <a
            href={CODEFORCES_REGISTER_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-primary min-h-[48px] w-full sm:w-auto px-5 py-3 text-base"
          >
            Create my Codeforces account
            <span className="sr-only"> (opens in a new tab)</span>
          </a>

          <a
            href="#step-fill-form"
            onClick={handleSkipToStep2}
            className="text-sm font-medium text-[var(--text)] underline underline-offset-2 hover:text-[var(--muted)]"
          >
            I already have an account
          </a>
        </div>

        <ul className="max-w-[75ch] list-disc space-y-1.5 pl-5 text-sm text-[var(--muted)]">
          <li>Pick a username you are happy to show publicly.</li>
          <li>Confirm your email when Codeforces asks.</li>
          <li>Remember your username: you will type it in the form.</li>
        </ul>

        <p className="max-w-[75ch] text-xs text-[var(--muted)]">
          The first {foundingCount} members verified by {formatShortDateWithYear(foundingUntil)} receive the Founding member badge. It is a thank-you for joining early. It does not change your score or team selection.
        </p>
      </section>

      <div className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5 space-y-5">
        <ol start={2} className="space-y-5">
          <li className="space-y-2 border-b border-[var(--line)] pb-5">
            <h2
              id="step-fill-form"
              ref={step2HeadingRef}
              tabIndex={-1}
              className="inline-block rounded-[4px] font-heading text-lg font-semibold text-[var(--text)] focus:outline focus:outline-2 focus:outline-[var(--focus)] focus:outline-offset-2"
            >
              2. Fill the registration form
            </h2>
            <p className="max-w-[75ch] text-sm text-[var(--muted)]">
              The form collects only your name, academic year, Codeforces handle, and consent. Never phone numbers or email addresses. Type your Codeforces username exactly. Not your email.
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
            <p className="max-w-[75ch] text-xs text-[var(--muted)]">
              Honest practice: no AI-written solutions.{' '}
              <Link
                to="/selection#honest-practice"
                className="font-medium text-[var(--text)] underline underline-offset-2 hover:text-[var(--muted)]"
              >
                See the rules.
              </Link>
            </p>
          </li>

          <li id="step-organization" className="space-y-4 border-b border-[var(--line)] pb-5">
            <h2 className="font-heading text-lg font-semibold text-[var(--text)]">
              3. Type GECP-ICPC in your Codeforces Organization box
            </h2>
            <p className="max-w-[75ch] text-sm text-[var(--muted)]">
              You are not joining a group. You only type this text in your profile. You do not need to fill in any other box on that page. Once verified, you never need to keep it set.
            </p>

            <div className="flex flex-wrap items-center gap-2 text-sm text-[var(--muted)]">
              <span>Organization text:</span>
              <code
                ref={orgCodeRef}
                className="select-all rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-2 py-0.5 text-xs font-semibold text-[var(--text)]"
              >
                {CODEFORCES_ORGANIZATION}
              </code>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <a
                href={CODEFORCES_SOCIAL_SETTINGS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary"
              >
                Open my Codeforces settings
                <span className="sr-only"> (opens in a new tab)</span>
              </a>

              <button
                type="button"
                onClick={handleCopyOrganization}
                className="btn-secondary cursor-pointer"
              >
                Copy GECP-ICPC
              </button>

              <span
                role="status"
                aria-live="polite"
                className="text-xs font-medium text-[var(--text)]"
              >
                {copyFeedback}
              </span>
            </div>

            <ol className="max-w-[75ch] list-decimal space-y-1 pl-5 text-sm text-[var(--muted)]">
              <li>Log in to Codeforces.</li>
              <li>On the settings page, find the box named Organization.</li>
              <li>Type GECP-ICPC.</li>
              <li>Click Save changes.</li>
            </ol>

            <p className="max-w-[75ch] text-xs text-[var(--muted)]">
              If Codeforces asks you to log in first, log in, then press the button again.
            </p>

            <div
              aria-hidden="true"
              className="pointer-events-none select-none max-w-sm rounded-[10px] border border-[var(--line)] bg-[var(--bg)] p-4 space-y-3"
            >
              <div className="text-xs font-semibold text-[var(--muted)]">Example of the box</div>
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-[var(--text)]">Organization</div>
                <div className="rounded-[4px] border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs font-mono text-[var(--text)]">
                  {CODEFORCES_ORGANIZATION}
                </div>
              </div>
              <div className="inline-block rounded-[4px] border border-[var(--btn-primary-border)] bg-[var(--btn-primary-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--btn-primary-text)]">
                Save changes
              </div>
              <div className="text-xs text-[var(--muted)]">
                Picture only. You type on the Codeforces page.
              </div>
            </div>
          </li>

          <li id="step-check-status" className="space-y-4">
            <h2 className="font-heading text-lg font-semibold text-[var(--text)]">
              4. Check your status
            </h2>
            <p className="max-w-[75ch] text-sm text-[var(--muted)]">
              The cohort data refreshes automatically every 6 hours. Enter your Codeforces username below to check whether your account is verified and listed.
            </p>

            <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3">
              <div className="min-w-[14rem] flex-1 max-w-sm space-y-1.5">
                <label
                  htmlFor="check-handle-input"
                  className="block text-xs font-medium text-[var(--muted)]"
                >
                  Codeforces username
                </label>
                <input
                  id="check-handle-input"
                  type="text"
                  value={handleInput}
                  onChange={(e) => setHandleInput(e.target.value)}
                  placeholder="e.g. your_username"
                  className="w-full rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] placeholder:text-[var(--muted)]"
                />
              </div>
              <button type="submit" className="btn-primary cursor-pointer">
                Check my status
              </button>
            </form>

            {statusQuery !== null && (
              <div
                aria-live="polite"
                className="rounded-[4px] border border-[var(--line)] bg-[var(--bg)] p-4 text-sm"
              >
                {statusQuery.kind === 'empty' && (
                  <p className="text-[var(--muted)]">
                    Type your Codeforces username above (for example,{' '}
                    <code className="text-[var(--text)]">your_username</code>) to check your status.
                  </p>
                )}

                {statusQuery.kind === 'email' && (
                  <p className="text-[var(--muted)]">
                    That looks like an email address. Type your Codeforces username.
                  </p>
                )}

                {statusQuery.kind === 'handle' && loading && (
                  <p className="text-[var(--muted)]">Checking latest cohort data…</p>
                )}

                {statusQuery.kind === 'handle' && !loading && error && (
                  <DataErrorNotice message={error} onRetry={retry} />
                )}

                {statusQuery.kind === 'handle' && !loading && !error && matchedMember && (
                  <div className="space-y-2">
                    <p className="font-medium text-[var(--text)]">You are on the board.</p>
                    <p className="text-xs text-[var(--muted)]">
                      {matchedMember.name} ({matchedMember.handle}) · {matchedMember.year} · Rating:{' '}
                      {matchedMember.rating !== null ? matchedMember.rating : 'Unrated'}
                      {matchedMember.verifiedOn ? ` · Verified on ${matchedMember.verifiedOn}` : ''}
                    </p>
                    <div>
                      <Link
                        to={`/u/${encodeURIComponent(matchedMember.handle)}`}
                        className="btn-secondary"
                      >
                        Open profile ({matchedMember.handle})
                      </Link>
                    </div>
                  </div>
                )}

                {statusQuery.kind === 'handle' && !loading && !error && !matchedMember && (
                  <div className="space-y-2.5 text-[var(--muted)]">
                    <p className="font-medium text-[var(--text)]">
                      We cannot see this handle yet.
                    </p>
                    <ol className="list-decimal space-y-1 pl-5 text-xs">
                      <li>You created a Codeforces account.</li>
                      <li>
                        <a
                          href={CODEFORCES_SOCIAL_SETTINGS_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-[var(--text)] underline underline-offset-2 hover:text-[var(--muted)]"
                        >
                          Your Organization is set to{' '}
                          <code className="text-[var(--text)]">{CODEFORCES_ORGANIZATION}</code>
                          <span className="sr-only"> (opens in a new tab)</span>
                        </a>
                        .
                      </li>
                      <li>You typed the same username in the form.</li>
                      <li>The next update has run. It happens every 6 hours.</li>
                    </ol>
                    <p className="text-xs">
                      <a
                        href={CODEFORCES_REGISTER_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-[var(--text)] underline underline-offset-2 hover:text-[var(--muted)]"
                      >
                        Create my Codeforces account
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    </p>
                  </div>
                )}
              </div>
            )}
          </li>
        </ol>
      </div>
    </PageIntro>
  );
}
