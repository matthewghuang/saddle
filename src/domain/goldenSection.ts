import {
  fitPreferentialGP,
  selectNextChallenger,
  type ConfidenceLevel,
  type GPPosterior,
  type PairwiseObservation,
} from './pbo';

export type { ConfidenceLevel, GPPosterior };

export const PHI = (Math.sqrt(5) - 1) / 2;

export type FitMode = 'setback' | 'height';

export interface MeasureScores {
  muscleEngagement: number; // -5 (A much better) to +5 (B much better)
  hipFunction: number;
  backAngle: number;
  stability: number;
}

export interface MeasureWeights {
  muscleEngagement: number; // >= 0
  hipFunction: number;
  backAngle: number;
  stability: number;
}

export interface SetbackPoint {
  id: string;
  value: number; // mm
  reused: boolean;
}

export interface IterationRecord {
  iteration: number;
  low: number;
  high: number;
  pointA: SetbackPoint;
  pointB: SetbackPoint;
  scores: MeasureScores | null;
  weights: MeasureWeights | null;
  compositeScore: number | null;
  winner: 'A' | 'B' | 'tie';
  strength?: number;
  confidence: ConfidenceLevel;
  timestamp: number;
}

export interface SearchSession {
  id: string;
  mode: FitMode;
  initialLow: number;
  initialHigh: number;
  low: number;
  high: number;
  tolerance: number;
  iteration: number;
  pointA: SetbackPoint;
  pointB: SetbackPoint;
  converged: boolean;
  finishedEarly: boolean;
  referenceLineY: number; // 0..1 normalized vertical position on video/screenshot
  history: IterationRecord[];
  createdAt: number;
}

export interface CreateSearchOptions {
  mode?: FitMode;
  low: number;
  high: number;
  tolerance: number;
  referenceLineY?: number;
}

let pointCounter = 0;

function makePoint(value: number, reused: boolean): SetbackPoint {
  pointCounter += 1;
  return {
    id: `pt-${Date.now()}-${pointCounter}`,
    value,
    reused,
  };
}

function historyToObservations(history: IterationRecord[]): PairwiseObservation[] {
  return history.map((rec) => ({
    a: rec.pointA.value,
    b: rec.pointB.value,
    winner: rec.winner,
    strength:
      rec.strength !== undefined
        ? rec.strength
        : rec.compositeScore !== null
          ? Math.min(1, Math.abs(rec.compositeScore) / 5)
          : 1,
    confidence: rec.confidence ?? 'high',
  }));
}

export function getPosterior(session: SearchSession): GPPosterior {
  return fitPreferentialGP(
    session.initialLow,
    session.initialHigh,
    historyToObservations(session.history),
  );
}

export function createSearchSession(options: CreateSearchOptions): SearchSession {
  const { mode = 'setback', low, high, tolerance, referenceLineY = 0.45 } = options;

  if (!Number.isFinite(low) || !Number.isFinite(high) || low >= high) {
    throw new Error('Minimum value must be less than maximum value.');
  }
  if (!Number.isFinite(tolerance) || tolerance <= 0) {
    throw new Error('Tolerance must be greater than zero.');
  }

  const span = high - low;
  const aVal = high - PHI * span;
  const bVal = low + PHI * span;

  return {
    id: `session-${Date.now()}`,
    mode,
    initialLow: low,
    initialHigh: high,
    low,
    high,
    tolerance,
    iteration: 1,
    pointA: makePoint(aVal, false),
    pointB: makePoint(bVal, false),
    converged: span <= tolerance,
    finishedEarly: false,
    referenceLineY,
    history: [],
    createdAt: Date.now(),
  };
}

export function computeCompositeScore(
  scores: MeasureScores,
  weights: MeasureWeights,
): number {
  const wM = Math.max(0, weights.muscleEngagement);
  const wH = Math.max(0, weights.hipFunction);
  const wB = Math.max(0, weights.backAngle);
  const wS = Math.max(0, weights.stability ?? 0);
  const sS = scores.stability ?? 0;
  const total = wM + wH + wB + wS;

  if (total <= 0) {
    return (scores.muscleEngagement + scores.hipFunction + scores.backAngle + sS) / 4;
  }

  return (
    (scores.muscleEngagement * wM +
      scores.hipFunction * wH +
      scores.backAngle * wB +
      sS * wS) /
    total
  );
}

export function advanceSearchByWinner(
  session: SearchSession,
  winner: 'A' | 'B' | 'tie',
  meta?: {
    scores: MeasureScores;
    weights: MeasureWeights;
    compositeScore: number;
  },
  confidence: ConfidenceLevel = 'high',
  strength?: number,
): SearchSession {
  const record: IterationRecord = {
    iteration: session.iteration,
    low: session.low,
    high: session.high,
    pointA: session.pointA,
    pointB: session.pointB,
    scores: meta ? { ...meta.scores } : null,
    weights: meta ? { ...meta.weights } : null,
    compositeScore: meta ? meta.compositeScore : null,
    winner,
    strength,
    confidence,
    timestamp: Date.now(),
  };

  const nextHistory = [...session.history, record];
  const posterior = fitPreferentialGP(
    session.initialLow,
    session.initialHigh,
    historyToObservations(nextHistory),
  );

  // Keep the winning point as the reused incumbent so the user only adjusts once
  const incumbent =
    winner === 'B'
      ? { ...session.pointB, reused: true }
      : { ...session.pointA, reused: true };

  const minSep = Math.max(session.tolerance * 0.5, (session.initialHigh - session.initialLow) * 0.03);
  const challengerVal = selectNextChallenger(posterior, incumbent.value, minSep);
  const challenger = makePoint(challengerVal, false);

  // Order A < B for intuitive left-to-right comparison
  const [nextA, nextB] =
    incumbent.value <= challenger.value
      ? [incumbent, challenger]
      : [challenger, incumbent];

  const nextLow = posterior.credibleLow;
  const nextHigh = posterior.credibleHigh;
  const converged =
    nextHistory.length >= 3 && nextHigh - nextLow <= session.tolerance;

  return {
    ...session,
    low: nextLow,
    high: nextHigh,
    iteration: session.iteration + 1,
    pointA: nextA,
    pointB: nextB,
    converged,
    history: nextHistory,
  };
}

export function advanceSearch(
  session: SearchSession,
  scores: MeasureScores,
  weights: MeasureWeights,
  confidence: ConfidenceLevel = 'high',
): SearchSession {
  const compositeScore = computeCompositeScore(scores, weights);
  const winner: 'A' | 'B' | 'tie' =
    compositeScore < 0 ? 'A' : compositeScore > 0 ? 'B' : 'tie';

  return advanceSearchByWinner(
    session,
    winner,
    {
      scores,
      weights,
      compositeScore,
    },
    confidence,
  );
}

export function undoLastIteration(session: SearchSession): SearchSession {
  if (session.history.length === 0) return session;
  const last = session.history[session.history.length - 1];
  const prevHistory = session.history.slice(0, -1);

  return {
    ...session,
    low: last.low,
    high: last.high,
    iteration: last.iteration,
    pointA: last.pointA,
    pointB: last.pointB,
    converged: false,
    finishedEarly: false,
    history: prevHistory,
  };
}

export function getBestEstimate(session: SearchSession): {
  midpoint: number;
  uncertainty: number;
} {
  const posterior = getPosterior(session);
  return {
    midpoint: posterior.bestValue,
    uncertainty: (posterior.credibleHigh - posterior.credibleLow) / 2,
  };
}

export function formatMm(value: number, decimals = 1): string {
  return `${value.toFixed(decimals)} mm`;
}
