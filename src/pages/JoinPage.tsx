import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import { BalloonGlyph } from '../components/BalloonRow';
import { PageIntro } from '../components/PageIntro';
import { StatusCheck } from '../components/StatusCheck';
import { SEASON_CONFIG } from '../lib/data';
import { formatShortDateWithYear } from '../lib/ist';
import {
  CODEFORCES_ORGANIZATION,
  CODEFORCES_REGISTER_URL,
  CODEFORCES_SOCIAL_SETTINGS_URL,
} from '../lib/links';
import { useRegisteredMember } from '../lib/useRegisteredMember';
import { isSafeHttpUrl } from '../lib/url';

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
  const {
    isRegisteredHere,
    member: registeredMember,
    forget,
  } = useRegisteredMember();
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

  const registrationSteps = (
    <>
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
            <StatusCheck />
          </li>
        </ol>
      </div>
    </>
  );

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

      {isRegisteredHere && registeredMember ? (
        <div className="space-y-6">
          <section
            aria-label="Registered status"
            className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="space-y-1">
                <h2 className="font-heading text-xl font-semibold text-[var(--text)]">
                  You are registered ✓
                </h2>
                <p className="text-sm text-[var(--muted)]">
                  {registeredMember.name} ({registeredMember.handle})
                </p>
              </div>
              <p className="text-xs text-[var(--muted)]">
                Not you?{' '}
                <button
                  type="button"
                  onClick={forget}
                  className="cursor-pointer rounded-[4px] font-medium text-[var(--text)] underline decoration-[var(--muted)] underline-offset-4 hover:text-[var(--focus)]"
                >
                  Forget me
                </button>
              </p>
            </div>

            <p className="max-w-[75ch] text-xs text-[var(--muted)]">
              Remembered on this device only. Forgetting clears this device&apos;s saved handle and brings back the steps.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                to={`/u/${encodeURIComponent(registeredMember.handle)}`}
                className="btn-primary"
              >
                My profile
              </Link>
              <Link to="/start" className="btn-secondary">
                Start here
              </Link>
            </div>
          </section>

          <details className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5">
            <summary className="cursor-pointer rounded-[4px] text-sm font-medium text-[var(--text)]">
              Show registration steps
            </summary>
            <div className="mt-5 space-y-6">{registrationSteps}</div>
          </details>
        </div>
      ) : (
        registrationSteps
      )}
    </PageIntro>
  );
}
