import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { MemberRecord } from '../lib/data';
import { parseHandleInput, type HandleParseResult } from '../lib/handle';
import { CODEFORCES_ORGANIZATION, CODEFORCES_REGISTER_URL, CODEFORCES_SOCIAL_SETTINGS_URL } from '../lib/links';
import {
  clearRememberedHandle,
  formatWelcomeHeading,
  isLocalStorageAvailable,
  isMemberWelcomed,
  markMemberWelcomed,
  setRememberedHandle,
  useRememberedHandle,
} from '../lib/onboarding';
import { useCohortData } from '../lib/useCohortData';
import { DataErrorNotice } from './DataErrorNotice';

interface StatusCheckProps {
  /** Hide the /start link when already rendered inside StartPage. */
  showStartLink?: boolean;
}

const SHORT_WELCOME_STEPS = [
  'Open the Board and tap your name.',
  'Solve one 800-rated problem from Home.',
  'Play the Saturday contest and upsolve missed problems.',
  'Come back each week as your balloons grow.',
] as const;

export function StatusCheck({ showStartLink = true }: StatusCheckProps) {
  const { data, loading, error, retry } = useCohortData();
  const [handleInput, setHandleInput] = useState('');
  const [statusQuery, setStatusQuery] = useState<HandleParseResult | null>(null);
  const [checkSeq, setCheckSeq] = useState(0);
  const [rememberedHandle] = useRememberedHandle();
  const [welcomeMember, setWelcomeMember] = useState<MemberRecord | null>(null);
  const [welcomeMode, setWelcomeMode] = useState<'dialog' | 'inline' | null>(null);

  const inputId = useId();
  const dialogTitleId = useId();
  const statusBoxRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogHeadingRef = useRef<HTMLHeadingElement>(null);
  const handledSeqRef = useRef(0);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setStatusQuery(parseHandleInput(handleInput));
    setCheckSeq((seq) => seq + 1);
  };

  const searchedHandle = statusQuery?.kind === 'handle' ? statusQuery.handle : '';
  const matchedMember =
    searchedHandle && data
      ? data.members.find(
          (m) => m.verified === true && m.handle.toLowerCase() === searchedHandle,
        ) ?? null
      : null;

  useEffect(() => {
    if (checkSeq === 0 || handledSeqRef.current === checkSeq) {
      return;
    }
    if (loading) {
      return;
    }
    handledSeqRef.current = checkSeq;

    if (error || !matchedMember) {
      setWelcomeMember(null);
      setWelcomeMode(null);
      return;
    }

    setRememberedHandle(matchedMember.handle);

    if (!isMemberWelcomed(matchedMember.handle)) {
      const storageOk = isLocalStorageAvailable();
      const dialogSupported =
        typeof HTMLDialogElement !== 'undefined' &&
        typeof dialogRef.current?.showModal === 'function';

      setWelcomeMember(matchedMember);
      setWelcomeMode(storageOk && dialogSupported ? 'dialog' : 'inline');
    } else {
      setWelcomeMember(null);
      setWelcomeMode(null);
    }
  }, [checkSeq, loading, error, matchedMember]);

  useEffect(() => {
    if (welcomeMode !== 'dialog' || !welcomeMember) {
      return;
    }
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (!dialog.open) {
      try {
        dialog.showModal();
      } catch {
        setWelcomeMode('inline');
        return;
      }
    }
    dialogHeadingRef.current?.focus();
  }, [welcomeMode, welcomeMember]);

  const dismissWelcome = (restoreFocus: boolean) => {
    if (welcomeMember) {
      markMemberWelcomed(welcomeMember.handle);
    }
    const dialog = dialogRef.current;
    if (dialog?.open) {
      dialog.close();
    }
    setWelcomeMode(null);
    setWelcomeMember(null);
    if (restoreFocus) {
      statusBoxRef.current?.focus();
    }
  };

  const welcomeHeading = welcomeMember ? formatWelcomeHeading(welcomeMember.name) : "You're in!";
  const isCurrentRemembered =
    Boolean(matchedMember) &&
    rememberedHandle === matchedMember?.handle.toLowerCase();

  return (
    <div className="space-y-4">
      <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3">
        <div className="min-w-[14rem] flex-1 max-w-sm space-y-1.5">
          <label
            htmlFor={inputId}
            className="block text-xs font-medium text-[var(--muted)]"
          >
            Codeforces username
          </label>
          <input
            id={inputId}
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
          ref={statusBoxRef}
          tabIndex={-1}
          aria-live="polite"
          className="rounded-[4px] border border-[var(--line)] bg-[var(--bg)] p-4 text-sm focus:outline focus:outline-2 focus:outline-[var(--focus)] focus:outline-offset-2"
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
            <div className="space-y-3">
              <p className="font-medium text-[var(--text)]">You are on the board.</p>
              <p className="text-xs text-[var(--muted)]">
                {matchedMember.name} ({matchedMember.handle}) · {matchedMember.year} · Rating:{' '}
                {matchedMember.rating !== null ? matchedMember.rating : 'Unrated'}
                {matchedMember.verifiedOn ? ` · Verified on ${matchedMember.verifiedOn}` : ''}
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  to={`/u/${encodeURIComponent(matchedMember.handle)}`}
                  className="btn-secondary"
                >
                  Open profile ({matchedMember.handle})
                </Link>
                {showStartLink && (
                  <Link to="/start" className="btn-secondary">
                    New here? Start here
                  </Link>
                )}
              </div>
              {isCurrentRemembered && (
                <p className="text-xs text-[var(--muted)]">
                  Remembered on this device only.{' '}
                  <button
                    type="button"
                    onClick={clearRememberedHandle}
                    className="cursor-pointer font-medium text-[var(--text)] underline underline-offset-2 hover:text-[var(--focus)]"
                  >
                    Forget.
                  </button>
                </p>
              )}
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

      {welcomeMode === 'inline' && welcomeMember && (
        <div
          role="region"
          aria-labelledby={dialogTitleId}
          className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4"
        >
          <h3
            id={dialogTitleId}
            tabIndex={-1}
            className="inline-block rounded-[4px] font-heading text-lg font-semibold text-[var(--text)] focus:outline focus:outline-2 focus:outline-[var(--focus)] focus:outline-offset-2"
          >
            {welcomeHeading}
          </h3>
          <ol className="list-decimal space-y-1.5 pl-5 text-sm text-[var(--muted)]">
            {SHORT_WELCOME_STEPS.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to={`/u/${encodeURIComponent(welcomeMember.handle)}`}
              onClick={() => dismissWelcome(false)}
              className="btn-primary"
            >
              Open my profile
            </Link>
            <Link
              to="/start"
              onClick={() => dismissWelcome(false)}
              className="btn-secondary"
            >
              Start here
            </Link>
            <button
              type="button"
              onClick={() => dismissWelcome(true)}
              className="btn-secondary cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      <dialog
        ref={dialogRef}
        aria-labelledby={dialogTitleId}
        onCancel={(event) => {
          event.preventDefault();
          dismissWelcome(true);
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-6 text-[var(--text)] backdrop:bg-black/60"
      >
        {welcomeMember && (
          <div className="space-y-4">
            <h2
              id={dialogTitleId}
              ref={dialogHeadingRef}
              tabIndex={-1}
              className="inline-block rounded-[4px] font-heading text-xl font-bold text-[var(--text)] focus:outline focus:outline-2 focus:outline-[var(--focus)] focus:outline-offset-2"
            >
              {welcomeHeading}
            </h2>
            <ol className="list-decimal space-y-1.5 pl-5 text-sm text-[var(--muted)]">
              {SHORT_WELCOME_STEPS.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to={`/u/${encodeURIComponent(welcomeMember.handle)}`}
                onClick={() => dismissWelcome(false)}
                className="btn-primary"
              >
                Open my profile
              </Link>
              <Link
                to="/start"
                onClick={() => dismissWelcome(false)}
                className="btn-secondary"
              >
                Start here
              </Link>
              <button
                type="button"
                onClick={() => dismissWelcome(true)}
                className="btn-secondary cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
