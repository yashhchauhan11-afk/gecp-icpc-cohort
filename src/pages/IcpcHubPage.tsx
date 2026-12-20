import { Link, NavLink, useParams } from 'react-router-dom';
import { MarkdownContent } from '../components/MarkdownContent';
import { PageIntro } from '../components/PageIntro';
import { hasVerifiedSource, ICPC_HUB_PAGES } from '../lib/icpcHub';

export function IcpcHubPage() {
  const { slug } = useParams<{ slug?: string }>();
  const activePage = slug
    ? ICPC_HUB_PAGES.find((page) => page.slug === slug) ?? null
    : ICPC_HUB_PAGES[0] ?? null;

  return (
    <PageIntro
      title="ICPC Hub"
      documentTitle={slug && activePage ? `${activePage.title} · ICPC Hub` : 'ICPC Hub'}
      description="Rules, calendar, eligibility, languages, India regionals, and contest day preparation."
    >
      <div className="grid gap-6 lg:grid-cols-[16rem_1fr] lg:items-start">
        <nav
          aria-label="ICPC Hub pages"
          className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-2"
        >
          <ul className="flex flex-wrap gap-1 lg:flex-col">
            {ICPC_HUB_PAGES.map((page) => {
              const isCurrent = activePage?.slug === page.slug;
              return (
                <li key={page.slug} className="lg:w-full">
                  <NavLink
                    to={`/icpc/${page.slug}`}
                    className={[
                      'block rounded-[4px] px-3 py-2 text-sm font-medium',
                      isCurrent
                        ? 'bg-[var(--bg)] text-[var(--text)] border border-[var(--line)]'
                        : 'text-[var(--muted)] border border-transparent hover:text-[var(--text)] hover:bg-[var(--bg)]',
                    ].join(' ')}
                    aria-current={isCurrent ? 'page' : undefined}
                  >
                    {page.title}
                  </NavLink>
                </li>
              );
            })}
            <li className="lg:w-full lg:border-t lg:border-[var(--line)] lg:pt-1 lg:mt-1">
              <Link
                to="/selection"
                className="block rounded-[4px] border border-transparent px-3 py-2 text-sm font-medium text-[var(--muted)] hover:bg-[var(--bg)] hover:text-[var(--text)]"
              >
                How selection works
              </Link>
            </li>
          </ul>
        </nav>

        {!activePage ? (
          <div className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5 space-y-3">
            <h2 className="font-heading text-xl font-semibold text-[var(--text)]">
              Topic not found
            </h2>
            <p className="max-w-[75ch] text-sm text-[var(--muted)]">
              That ICPC Hub page does not exist. Pick one of the six topics to read verified rules and notes.
            </p>
            <div>
              <Link to="/icpc" className="btn-primary">
                Open ICPC Hub
              </Link>
            </div>
          </div>
        ) : (
          <article className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6 space-y-5">
            <header className="space-y-3 border-b border-[var(--line)] pb-4">
              <h2 className="font-heading text-2xl font-bold tracking-tight text-[var(--text)]">
                {activePage.title}
              </h2>

              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
                {hasVerifiedSource(activePage.source) ? (
                  <>
                    <span>Verified on {activePage.verifiedOn}</span>
                    <span aria-hidden="true">·</span>
                    <a
                      href={activePage.source}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[var(--text)] underline underline-offset-2 hover:text-[var(--muted)] break-all"
                    >
                      {activePage.source}
                    </a>
                  </>
                ) : (
                  <>
                    <span>Checked on {activePage.verifiedOn}</span>
                    <span className="rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-2 py-0.5 font-medium text-[var(--text)]">
                      Official source pending
                    </span>
                  </>
                )}
              </div>
            </header>

            <MarkdownContent markdown={activePage.body} />
          </article>
        )}
      </div>
    </PageIntro>
  );
}
