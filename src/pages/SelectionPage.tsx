import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { MarkdownContent } from '../components/MarkdownContent';
import { PageIntro } from '../components/PageIntro';
import { SCORING_CONFIG, SEASON_CONFIG } from '../lib/data';
import {
  formatShortDateWithYear,
  getSeasonSelectionMonthLabel,
  getSeasonSelectionMonthShortLabel,
} from '../lib/ist';
import {
  getSelectionDocument,
  parseQuestionsBlock,
  SELECTION_CONFIG,
} from '../lib/selection';
import { computeSelectionExample, WORKED_EXAMPLE_INPUTS } from '../lib/selectionScore';
import { isSafeHttpUrl } from '../lib/url';

function DecisionValue({ value }: { value: string | undefined }) {
  const trimmed = (value ?? '').trim();
  if (!trimmed) {
    return (
      <span className="inline-block rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-2 py-0.5 text-xs font-medium text-[var(--text)]">
        To be announced
      </span>
    );
  }
  return <span className="text-sm text-[var(--text)]">{trimmed}</span>;
}

export function SelectionPage() {
  const { hash } = useLocation();
  const doc = getSelectionDocument();
  const example = computeSelectionExample(SCORING_CONFIG);
  const reportUrl = SEASON_CONFIG.forms?.report?.trim() ?? '';
  const hasReportUrl = isSafeHttpUrl(reportUrl);
  const foundingCount = SEASON_CONFIG.earlyBoard?.foundingBadgeCount ?? 15;
  const foundingUntil = SEASON_CONFIG.earlyBoard?.foundingBadgeUntil ?? '2027-01-31';

  useEffect(() => {
    const cleanId = hash.replace(/^#/, '').trim();
    if (!cleanId) {
      return;
    }
    const sectionEl = document.getElementById(cleanId);
    const headingEl = document.getElementById(`heading-${cleanId}`);
    if (sectionEl) {
      sectionEl.scrollIntoView({ behavior: 'auto' });
    }
    if (headingEl) {
      headingEl.focus({ preventScroll: true });
    }
  }, [hash]);

  const weights = SCORING_CONFIG.weights;
  const targets = SCORING_CONFIG.targets;
  const growthMinSolves = targets.growthMinSeasonSolves ?? 16;
  const growthSampleSize = targets.growthSampleSize ?? 8;
  const contestsWeight = weights.contests + weights.upsolves;
  const scoreBars = [
    {
      label: 'Consistency',
      maxPoints: weights.consistency,
      color: 'var(--balloon-2)',
      description: 'Average weekly credit across counted weeks, including part credit.',
    },
    {
      label: 'Contests and upsolves',
      maxPoints: contestsWeight,
      color: 'var(--balloon-3)',
      description:
        'A contest played is a rated Codeforces round or the weekly club round. Played means you made at least one submission in the round during its week.',
    },
    {
      label: 'Difficulty growth',
      maxPoints: weights.growth,
      color: 'var(--balloon-4)',
      description: `Gain from your first ${growthSampleSize} to latest ${growthSampleSize} season quality solves (needs ${growthMinSolves} solves).`,
    },
    {
      label: 'Mock contests',
      maxPoints: weights.mock,
      color: 'var(--balloon-1)',
      description: 'Teamwork score from shared-computer team practice contests (— means not scored yet).',
    },
  ];

  const decisionRows = [
    { label: 'Final decision', value: SELECTION_CONFIG.finalDecision },
    { label: 'Maximum teams', value: SELECTION_CONFIG.maxTeams },
    { label: 'Tie-break rule', value: SELECTION_CONFIG.tieBreak },
    { label: 'Faculty coach', value: SELECTION_CONFIG.coach },
    { label: 'Language policy', value: SELECTION_CONFIG.languagePolicy },
    { label: 'Fees and travel', value: SELECTION_CONFIG.feesAndTravel },
  ];

  return (
    <PageIntro
      title={doc.title}
      description={`Plain guide to weekly practice, season scoring, and ${getSeasonSelectionMonthLabel(SEASON_CONFIG.end)} ICPC team selection.`}
    >
      {doc.updatedOn && (
        <p className="text-xs font-medium text-[var(--muted)]">
          Last updated: <span className="tabular-nums text-[var(--text)]">{doc.updatedOn}</span>
        </p>
      )}

      <div className="space-y-6">
        {doc.sections.map((section) => {
          const isQuestions = section.id === 'questions';
          const questions = isQuestions ? parseQuestionsBlock(section.body) : [];

          return (
            <section
              key={section.id}
              id={section.id}
              aria-labelledby={`heading-${section.id}`}
              className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4"
            >
              <h2
                id={`heading-${section.id}`}
                tabIndex={-1}
                className="inline-block rounded-[4px] font-heading text-xl font-semibold text-[var(--text)] focus:outline focus:outline-2 focus:outline-[var(--focus)] focus:outline-offset-2"
              >
                {section.heading}
              </h2>

              {!isQuestions && section.body && <MarkdownContent markdown={section.body} />}

              {section.id === 'timeline' && (
                <div className="space-y-4">
                  <ul className="space-y-2.5 border-l-2 border-[var(--line)] pl-4 text-sm text-[var(--muted)]">
                    <li>
                      <strong className="font-semibold text-[var(--text)]">
                        {SEASON_CONFIG.start} to {SEASON_CONFIG.end}:
                      </strong>{' '}
                      weekly practice and Saturday virtual contests.
                    </li>
                    <li>
                      <strong className="font-semibold text-[var(--text)]">
                        {getSeasonSelectionMonthShortLabel(SEASON_CONFIG.end)}:
                      </strong>{' '}
                      three-student ICPC teams are formed.
                    </li>
                  </ul>

                  <div className="rounded-[4px] border border-[var(--line)] bg-[var(--bg)] p-4 space-y-2">
                    <p className="text-xs font-semibold text-[var(--text)]">
                      Reported in the 2026 season, confirm every year
                    </p>
                    <ul className="space-y-1.5 text-sm text-[var(--muted)]">
                      <li>
                        <strong className="font-semibold text-[var(--text)]">
                          Roughly Jun to Sep:
                        </strong>{' '}
                        team registration window.
                      </li>
                      <li>
                        <strong className="font-semibold text-[var(--text)]">Around Oct:</strong>{' '}
                        online preliminary contest round.
                      </li>
                      <li>
                        <strong className="font-semibold text-[var(--text)]">
                          Around Dec and Jan:
                        </strong>{' '}
                        onsite regional rounds.
                      </li>
                    </ul>
                  </div>
                </div>
              )}

              {section.id === 'how-your-score-is-built' && (
                <div className="space-y-5">
                  <div className="space-y-4" aria-label="Score breakdown bars">
                    {scoreBars.map((bar) => {
                      const widthPct =
                        example.maxTotal > 0 ? Math.round((bar.maxPoints / example.maxTotal) * 100) : 0;
                      return (
                        <div key={bar.label} className="space-y-1.5">
                          <div className="flex items-baseline justify-between gap-2 text-sm">
                            <span className="font-semibold text-[var(--text)]">{bar.label}</span>
                            <span className="tabular-nums text-xs font-medium text-[var(--muted)]">
                              {bar.maxPoints} / {example.maxTotal}
                            </span>
                          </div>
                          <div className="h-2.5 w-full overflow-hidden rounded-[4px] border border-[var(--line)] bg-[var(--bg)]">
                            <div
                              className="h-full"
                              style={{ width: `${widthPct}%`, backgroundColor: bar.color }}
                            />
                          </div>
                          <p className="max-w-[75ch] text-xs text-[var(--muted)]">{bar.description}</p>
                        </div>
                      );
                    })}
                  </div>

                  <div
                    aria-label="Worked score example"
                    className="rounded-[4px] border border-[var(--line)] bg-[var(--bg)] p-4 space-y-2.5"
                  >
                    <p className="text-xs font-semibold text-[var(--text)]">
                      Example, not a real member
                    </p>
                    <p className="max-w-[75ch] text-sm text-[var(--muted)]">
                      {WORKED_EXAMPLE_INPUTS.countedWeeks} counted weeks ({WORKED_EXAMPLE_INPUTS.fullWeeks}{' '}
                      full weeks and {WORKED_EXAMPLE_INPUTS.partialWeeks} weeks with{' '}
                      {WORKED_EXAMPLE_INPUTS.partialWeekSolves} solves), {WORKED_EXAMPLE_INPUTS.ratedContests}{' '}
                      rated contests, {WORKED_EXAMPLE_INPUTS.upsolves} upsolves, latest{' '}
                      {growthSampleSize} solves median {WORKED_EXAMPLE_INPUTS.medianGrowthPoints} points
                      above first {growthSampleSize}, mock score {WORKED_EXAMPLE_INPUTS.mockScore}.
                    </p>
                    <p className="tabular-nums text-sm font-semibold text-[var(--text)]">
                      {example.consistency} + {example.contestsAndUpsolves} + {example.growth} +{' '}
                      {example.mock} = {example.total} out of {example.maxTotal}
                    </p>
                  </div>
                </div>
              )}

              {section.id === 'what-counts' && (
                <p className="max-w-[75ch] rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)]">
                  Quality solves only: problem rating must be at least max(
                  {SCORING_CONFIG.minProblemRating}, your rating minus{' '}
                  {SCORING_CONFIG.ratingFloorOffset}), capped at{' '}
                  {SCORING_CONFIG.maxQualitySolvesPerWeek} per week.
                </p>
              )}

              {section.id === 'mock-contests' && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5">
                  <span className="text-sm font-medium text-[var(--muted)]">
                    Mock selection criteria
                  </span>
                  <DecisionValue value={SELECTION_CONFIG.mockCriteria} />
                </div>
              )}

              {section.id === 'how-teams-are-chosen-in-july' && (
                <dl className="divide-y divide-[var(--line)] rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-4">
                  {decisionRows.map((row) => (
                    <div
                      key={row.label}
                      className="flex flex-wrap items-baseline justify-between gap-2 py-2.5"
                    >
                      <dt className="text-sm font-medium text-[var(--muted)]">{row.label}</dt>
                      <dd className="max-w-[42ch] text-right sm:text-left">
                        <DecisionValue value={row.value} />
                      </dd>
                    </div>
                  ))}
                </dl>
              )}

              {section.id === 'fair-play-and-rules' && (
                <div className="space-y-3">
                  <p className="max-w-[75ch] rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--muted)]">
                    The first {foundingCount} members verified by{' '}
                    {formatShortDateWithYear(foundingUntil)} get a Founding member badge. It is a
                    thank-you for joining early. It does not change your score or team selection.
                  </p>
                  <dl className="divide-y divide-[var(--line)] rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 py-2.5">
                      <dt className="text-sm font-medium text-[var(--muted)]">
                        Questions and appeals
                      </dt>
                      <dd className="max-w-[42ch]">
                        <DecisionValue value={SELECTION_CONFIG.appeals} />
                      </dd>
                    </div>
                    <div className="flex flex-wrap items-baseline justify-between gap-2 py-2.5">
                      <dt className="text-sm font-medium text-[var(--muted)]">Late joiners</dt>
                      <dd className="max-w-[42ch]">
                        <DecisionValue value={SELECTION_CONFIG.lateJoiners} />
                      </dd>
                    </div>
                  </dl>
                  {hasReportUrl && (
                    <div>
                      <a
                        href={reportUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-secondary"
                      >
                        Ask a question or file an appeal
                      </a>
                    </div>
                  )}
                </div>
              )}

              {section.id === 'honest-practice' && hasReportUrl && (
                <div>
                  <a
                    href={reportUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary"
                  >
                    Ask the organisers or report an appeal
                  </a>
                </div>
              )}

              {isQuestions && (
                <div className="divide-y divide-[var(--line)]">
                  {questions.map((item) => (
                    <div key={item.question} className="space-y-2 py-3 first:pt-0 last:pb-0">
                      <h3 className="font-heading text-base font-semibold text-[var(--text)]">
                        {item.question}
                      </h3>
                      <MarkdownContent markdown={item.answer} />
                      {item.question.toLowerCase().includes('pay') && (
                        <div className="flex flex-wrap items-center gap-2 pt-1 text-sm">
                          <span className="font-medium text-[var(--muted)]">Who pays:</span>
                          <DecisionValue value={SELECTION_CONFIG.feesAndTravel} />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </PageIntro>
  );
}
