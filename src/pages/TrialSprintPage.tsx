import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageIntro } from '../components/PageIntro';

const STORAGE_KEY = 'gecp-trial-sprint-v1';

const SPRINT_DAYS = [
  {
    day: 1,
    title: 'Align on language and roles',
    detail: 'Pick C++ or Java as your main contest language and decide who handles fast reads, math, and implementation.',
  },
  {
    day: 2,
    title: 'Set up one shared workspace',
    detail: 'Agree on one template, fast I/O, and compile-and-run commands on a single laptop.',
  },
  {
    day: 3,
    title: 'Rotate driver and navigator',
    detail: 'Solve three 900–1200 rated problems together on one laptop, swapping who types after each problem.',
  },
  {
    day: 4,
    title: 'Run a 90-minute mini-contest',
    detail: 'Pick a past Codeforces Div. 3 or Div. 4 round and solve three or four problems under contest timing.',
  },
  {
    day: 5,
    title: 'Upsolve and review penalties',
    detail: 'Upsolve at least two missed problems from Day 4 and trace what caused any wrong submissions.',
  },
  {
    day: 6,
    title: 'Practice debugging on paper',
    detail: 'Print or read one teammate’s failing solution away from the keyboard while another teammate codes the next problem.',
  },
  {
    day: 7,
    title: 'Two-hour mock prelim and retrospective',
    detail: 'Simulate a shared-laptop contest block, then decide if your group wants to register as a regular squad.',
  },
] as const;

function loadCompletedDays(): number[] {
  if (typeof window === 'undefined') {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter((item): item is number => typeof item === 'number' && item >= 1 && item <= 7);
  } catch {
    return [];
  }
}

function saveCompletedDays(days: number[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(days));
  } catch {
    // Ignore storage errors in restricted or private browser modes.
  }
}

function clearCompletedDays(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors in restricted or private browser modes.
  }
}

export function TrialSprintPage() {
  const [completed, setCompleted] = useState<number[]>(loadCompletedDays);

  useEffect(() => {
    saveCompletedDays(completed);
  }, [completed]);

  const toggleDay = (day: number) => {
    setCompleted((prev) =>
      prev.includes(day) ? prev.filter((item) => item !== day) : [...prev, day].sort((a, b) => a - b),
    );
  };

  const resetChecklist = () => {
    setCompleted([]);
    clearCompletedDays();
  };

  return (
    <PageIntro
      title="Trial sprint"
      description="A seven-day practice checklist to test team chemistry before locking in a three-person ICPC squad."
    >
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--line)] bg-[var(--surface)] px-5 py-3.5">
        <p className="text-xs text-[var(--muted)]">
          Progress is saved only in this browser’s <code className="text-[var(--text)]">localStorage</code> and is never sent to any server.
        </p>
        <div className="flex items-center gap-3">
          <span className="tabular-nums text-xs font-semibold text-[var(--text)]">
            {completed.length} / {SPRINT_DAYS.length} days complete
          </span>
          <button
            type="button"
            onClick={resetChecklist}
            className="btn-secondary cursor-pointer py-1 text-xs"
          >
            Reset
          </button>
        </div>
      </div>

      <ol className="divide-y divide-[var(--line)] rounded-[10px] border border-[var(--line)] bg-[var(--surface)]">
        {SPRINT_DAYS.map((item) => {
          const checked = completed.includes(item.day);
          const checkboxId = `trial-day-${item.day}`;
          return (
            <li key={item.day} className="p-4 sm:p-5">
              <label htmlFor={checkboxId} className="flex cursor-pointer items-start gap-3.5">
                <input
                  id={checkboxId}
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleDay(item.day)}
                  className="mt-1 h-4 w-4 shrink-0 rounded-[4px] border border-[var(--line)] accent-[var(--focus)]"
                />
                <div className="space-y-1">
                  <span className="block font-heading text-base font-semibold text-[var(--text)]">
                    Day {item.day}: {item.title}
                  </span>
                  <span className="block max-w-[75ch] text-sm text-[var(--muted)]">
                    {item.detail}
                  </span>
                </div>
              </label>
            </li>
          );
        })}
      </ol>

      <div>
        <Link to="/squads" className="btn-secondary">
          Back to squads
        </Link>
      </div>
    </PageIntro>
  );
}
