import { Link } from 'react-router-dom';
import { PageIntro } from '../components/PageIntro';

export function NotFoundPage() {
  return (
    <PageIntro
      title="Page not found"
      description="The route you opened does not exist in this portal. Use one of the links below to get back."
    >
      <div className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4">
        <p className="max-w-[75ch] text-sm text-[var(--muted)]">
          Check the address or jump directly to the scoreboard, ICPC Hub, or roadmap.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Link to="/" className="btn-primary">
            Return home
          </Link>
          <Link to="/board" className="btn-secondary">
            Open the board
          </Link>
          <Link to="/icpc" className="btn-secondary">
            ICPC Hub
          </Link>
        </div>
      </div>
    </PageIntro>
  );
}
