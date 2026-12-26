export interface ScoringWeights {
  consistency: number;
  contests: number;
  upsolves: number;
  growth: number;
  mock: number;
}

export interface ScoringTargets {
  consistencyWeeklyTarget?: number;
  consistencyContestWorth?: number;
  ratedContests: number;
  upsolves: number;
  growthDivisor: number;
  growthMinSeasonSolves?: number;
  growthSampleSize?: number;
}

export interface ScoringSpec {
  weights: ScoringWeights;
  targets: ScoringTargets;
}

export interface WorkedExampleBreakdown {
  consistency: number;
  contestsAndUpsolves: number;
  growth: number;
  mock: number;
  total: number;
  maxTotal: number;
}

export const WORKED_EXAMPLE_INPUTS = {
  countedWeeks: 20,
  fullWeeks: 10,
  partialWeeks: 10,
  partialWeekSolves: 2,
  ratedContests: 6,
  upsolves: 10,
  medianGrowthPoints: 200,
  mockScore: 9,
} as const;

export function computeSelectionExample(scoring: ScoringSpec): WorkedExampleBreakdown {
  const { weights, targets } = scoring;
  const weeklyTarget = targets.consistencyWeeklyTarget ?? 5;
  const fullCredit = WORKED_EXAMPLE_INPUTS.fullWeeks * 1;
  const partialCredit =
    WORKED_EXAMPLE_INPUTS.partialWeeks *
    Math.min(1, WORKED_EXAMPLE_INPUTS.partialWeekSolves / weeklyTarget);
  const consistency =
    weights.consistency * ((fullCredit + partialCredit) / WORKED_EXAMPLE_INPUTS.countedWeeks);
  const contestPart =
    weights.contests * Math.min(1, WORKED_EXAMPLE_INPUTS.ratedContests / targets.ratedContests);
  const upsolvePart =
    weights.upsolves * Math.min(1, WORKED_EXAMPLE_INPUTS.upsolves / targets.upsolves);
  const contestsAndUpsolves = contestPart + upsolvePart;
  const growth =
    weights.growth *
    Math.max(0, Math.min(1, WORKED_EXAMPLE_INPUTS.medianGrowthPoints / targets.growthDivisor));
  const mock = Math.max(0, Math.min(weights.mock, WORKED_EXAMPLE_INPUTS.mockScore));
  const total = consistency + contestsAndUpsolves + growth + mock;
  const maxTotal =
    weights.consistency + weights.contests + weights.upsolves + weights.growth + weights.mock;

  return {
    consistency,
    contestsAndUpsolves,
    growth,
    mock,
    total,
    maxTotal,
  };
}
