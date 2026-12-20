import { Link } from 'react-router-dom';
import roadmapData from '../../content/roadmap.json';
import { PageIntro } from '../components/PageIntro';
import { isSafeHttpUrl } from '../lib/url';

interface ReadingItem {
  title: string;
  url: string;
  source: string;
}

interface PracticeItem {
  label: string;
  url: string;
}

interface RoadmapStep {
  step: number;
  title: string;
  goal: string;
  reading: ReadingItem[];
  practice: PracticeItem[];
}

const STEPS = (roadmapData as { steps: RoadmapStep[] }).steps;

export function RoadmapPage() {
  return (
    <PageIntro
      title="Roadmap"
      description="Ten ordered competitive programming steps with reading guides and Codeforces practice filters."
    >
      <div className="flex flex-wrap items-center gap-3">
        <Link to="/contests" className="btn-primary">
          Weekly contest schedule
        </Link>
        <Link to="/board" className="btn-secondary">
          Open the board
        </Link>
      </div>

      <nav
        aria-label="Roadmap steps"
        className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-4"
      >
        <ul className="flex flex-wrap gap-2">
          {STEPS.map((item) => (
            <li key={item.step}>
              <a
                href={`#step-${item.step}`}
                className="inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 text-xs font-medium text-[var(--text)] hover:border-[var(--muted)]"
              >
                <span className="tabular-nums text-[var(--muted)]">
                  {String(item.step).padStart(2, '0')}
                </span>
                <span>{item.title}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <ol className="space-y-4">
        {STEPS.map((item) => {
          const safeReading = item.reading.filter((r) => isSafeHttpUrl(r.url));
          const safePractice = item.practice.filter((p) => isSafeHttpUrl(p.url));

          return (
            <li
              key={item.step}
              id={`step-${item.step}`}
              className="scroll-mt-6 rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4"
            >
              <div className="flex flex-wrap items-baseline gap-3">
                <span className="rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-2 py-0.5 tabular-nums text-xs font-semibold text-[var(--muted)]">
                  {String(item.step).padStart(2, '0')}
                </span>
                <h2 className="font-heading text-xl font-bold text-[var(--text)]">
                  {item.title}
                </h2>
              </div>

              <p className="max-w-[75ch] text-sm leading-relaxed text-[var(--muted)]">
                {item.goal}
              </p>

              <div className="grid gap-4 border-t border-[var(--line)] pt-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-[var(--text)]">Reading</h3>
                  <ul className="space-y-1.5 text-sm">
                    {safeReading.map((r) => (
                      <li key={r.url}>
                        <a
                          href={r.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[var(--text)] underline underline-offset-2 hover:text-[var(--muted)]"
                        >
                          {r.title}
                        </a>
                        <span className="ml-2 text-xs text-[var(--muted)]">({r.source})</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-[var(--text)]">
                    Codeforces practice filters
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {safePractice.map((p) => (
                      <a
                        key={p.url}
                        href={p.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 text-xs font-medium text-[var(--text)] hover:border-[var(--muted)]"
                      >
                        {p.label}
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </PageIntro>
  );
}
