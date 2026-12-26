import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { SEASON_CONFIG } from '../lib/data';
import { formatSeasonRangeLabel } from '../lib/ist';
import { isSafeHttpUrl } from '../lib/url';
import {
  applyTheme,
  getInitialTheme,
  hasSavedThemePreference,
  type Theme,
} from '../lib/theme';
import { useBalloonTipHidden } from '../lib/balloonTip';
import {
  getConfiguredSeasonName,
  setSeasonalHidden,
  syncSeasonalAttribute,
} from '../lib/seasonal';

const NAV_ITEMS = [
  { to: '/', label: 'Home', end: true },
  { to: '/board', label: 'Board', end: false },
  { to: '/icpc', label: 'ICPC Hub', end: false },
  { to: '/roadmap', label: 'Roadmap', end: false },
  { to: '/squads', label: 'Squads', end: false },
] as const;

export function Layout() {
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [seasonalActive, setSeasonalActive] = useState<string | null>(() => syncSeasonalAttribute());
  const [balloonTipHidden, setBalloonTipHidden] = useBalloonTipHidden();
  const configuredSeason = getConfiguredSeasonName();

  useEffect(() => {
    applyTheme(theme, false);
  }, [theme]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: light)');
    const handleChange = (event: MediaQueryListEvent) => {
      if (!hasSavedThemePreference()) {
        setTheme(event.matches ? 'light' : 'dark');
      }
    };
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, []);

  const reportUrl = SEASON_CONFIG.forms?.report?.trim() ?? '';
  const showReportLink = isSafeHttpUrl(reportUrl);

  const toggleTheme = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    applyTheme(next, true);
  };

  const toggleSeasonal = () => {
    setSeasonalHidden(Boolean(seasonalActive));
    setSeasonalActive(syncSeasonalAttribute());
  };

  return (
    <div className="min-h-dvh flex flex-col text-[var(--text)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-[4px] focus:bg-[var(--surface)] focus:px-3 focus:py-2 focus:text-sm focus:text-[var(--text)] focus:outline focus:outline-2 focus:outline-[var(--focus)]"
      >
        Skip to content
      </a>

      <div className="border-b border-[var(--line)] bg-[var(--surface)]">
        <div className="mx-auto flex w-full max-w-[72rem] items-center justify-between px-4 py-1.5 sm:px-6">
          <span className="text-[11px] font-bold tracking-[0.06em] uppercase text-[var(--text)]">
            MADE BY YASH CHAUHAN
          </span>
          <span className="text-xs text-[var(--muted)]">
            GEC Patan · {formatSeasonRangeLabel(SEASON_CONFIG.start, SEASON_CONFIG.end)}
          </span>
        </div>
      </div>

      {seasonalActive === 'winter' && (
        <div
          aria-hidden="true"
          className="winter-garland border-b border-[var(--line)]"
        />
      )}

      <header className="border-b border-[var(--line)] bg-[var(--bg)]">
        <div className="mx-auto flex w-full max-w-[72rem] items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-6">
            <Link
              to="/"
              className="font-heading text-lg font-bold tracking-tight text-[var(--text)] whitespace-nowrap"
            >
              GECP ICPC Club
            </Link>

            <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1">
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    [
                      'rounded-[4px] px-3 py-1.5 text-sm font-medium whitespace-nowrap',
                      isActive
                        ? 'bg-[var(--surface)] text-[var(--text)] border border-[var(--line)]'
                        : 'text-[var(--muted)] border border-transparent hover:text-[var(--text)] hover:bg-[var(--surface)]',
                    ].join(' ')
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            aria-pressed={theme === 'light'}
            className="rounded-[4px] border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--muted)] cursor-pointer whitespace-nowrap"
          >
            {theme === 'dark' ? 'Light theme' : 'Dark theme'}
          </button>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto w-full max-w-[72rem] flex-1 px-4 py-8 pb-24 sm:px-6 md:pb-12"
      >
        <Outlet />
      </main>

      <footer className="border-t border-[var(--line)] bg-[var(--bg)] pb-20 md:pb-0">
        <div className="mx-auto flex w-full max-w-[72rem] flex-wrap items-center justify-between gap-4 px-4 py-5 text-sm text-[var(--muted)] sm:px-6">
          <div className="space-y-0.5">
            <p>Government Engineering College, Patan — ICPC practice cohort</p>
            <p>Student-run club. Not an official GTU website.</p>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            {balloonTipHidden && (
              <button
                type="button"
                onClick={() => setBalloonTipHidden(false)}
                className="cursor-pointer hover:text-[var(--text)]"
              >
                Show balloon tip
              </button>
            )}
            {configuredSeason === 'winter' && (
              <button
                type="button"
                onClick={toggleSeasonal}
                className="cursor-pointer hover:text-[var(--text)]"
              >
                {seasonalActive ? 'Hide winter decorations' : 'Show winter decorations'}
              </button>
            )}
            {showReportLink && (
              <a
                href={reportUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[var(--text)]"
              >
                Spot a mistake? Tell us
              </a>
            )}
            <Link to="/start" className="hover:text-[var(--text)]">
              Start here
            </Link>
            <Link to="/conduct" className="hover:text-[var(--text)]">
              Conduct
            </Link>
            <Link to="/privacy" className="hover:text-[var(--text)]">
              Privacy
            </Link>
          </div>
        </div>
      </footer>

      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--line)] bg-[var(--surface)] md:hidden"
      >
        <ul className="grid grid-cols-5">
          {NAV_ITEMS.map((item) => (
            <li key={item.to}>
              <NavLink
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  [
                    'flex min-h-[48px] items-center justify-center px-1 py-2 text-center text-xs font-medium',
                    isActive
                      ? 'text-[var(--text)] bg-[var(--bg)] border-t-2 border-[var(--focus)]'
                      : 'text-[var(--muted)] hover:text-[var(--text)]',
                  ].join(' ')
                }
              >
                {item.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
