export type ConfidenceLevel = 'low' | 'medium' | 'high';

export interface PairwiseObservation {
  a: number;
  b: number;
  winner: 'A' | 'B' | 'tie';
  /** 0..1 relative strength (1 for binary better/worse, |composite|/5 for sliders) */
  strength: number;
  confidence: ConfidenceLevel;
}

export interface GPPosterior {
  grid: number[];
  mean: number[];
  std: number[];
  bestValue: number;
  bestIndex: number;
  credibleLow: number;
  credibleHigh: number;
}

const CONFIDENCE_BETA: Record<ConfidenceLevel, number> = {
  low: 0.75,
  medium: 1.8,
  high: 3.2,
};

function sigmoid(z: number): number {
  if (z >= 0) {
    const e = Math.exp(-z);
    return 1 / (1 + e);
  }
  const e = Math.exp(z);
  return e / (1 + e);
}

/** Standard normal CDF approximation (Abramowitz & Stegun 7.1.26) */
function normalCdf(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989422804014327 * Math.exp((-x * x) / 2);
  const p =
    d *
    t *
    (0.31938153 +
      t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return x >= 0 ? 1 - p : p;
}

function normalPdf(x: number): number {
  return 0.3989422804014327 * Math.exp((-x * x) / 2);
}

/** Invert a symmetric positive-definite matrix via Cholesky decomposition. */
function invertSPD(A: number[][]): number[][] {
  const n = A.length;
  const L: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));

  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let sum = A[i][j];
      for (let k = 0; k < j; k++) {
        sum -= L[i][k] * L[j][k];
      }
      if (i === j) {
        L[i][j] = Math.sqrt(Math.max(1e-10, sum));
      } else {
        L[i][j] = sum / L[j][j];
      }
    }
  }

  // Solve L * Y = I
  const invL: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++) {
    invL[i][i] = 1 / L[i][i];
    for (let j = i + 1; j < n; j++) {
      let sum = 0;
      for (let k = i; k < j; k++) {
        sum -= L[j][k] * invL[k][i];
      }
      invL[j][i] = sum / L[j][j];
    }
  }

  // A^-1 = invL^T * invL
  const inv: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = i; j < n; j++) {
      let sum = 0;
      for (let k = j; k < n; k++) {
        sum += invL[k][i] * invL[k][j];
      }
      inv[i][j] = sum;
      inv[j][i] = sum;
    }
  }
  return inv;
}

function nearestGridIndex(grid: number[], value: number): number {
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < grid.length; i++) {
    const d = Math.abs(grid[i] - value);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

/**
 * Fits a 1D Preferential Gaussian Process (Laplace approximation) over [low, high].
 */
export function fitPreferentialGP(
  low: number,
  high: number,
  observations: PairwiseObservation[],
  gridSize = 41,
): GPPosterior {
  const span = Math.max(1e-6, high - low);
  const grid = Array.from(
    { length: gridSize },
    (_, i) => low + (span * i) / (gridSize - 1),
  );

  const lengthscale = span * 0.24;
  const jitter = 1e-3;

  // Prior covariance K
  const K: number[][] = Array.from({ length: gridSize }, (_, i) =>
    Array.from({ length: gridSize }, (_, j) => {
      const d = (grid[i] - grid[j]) / lengthscale;
      return Math.exp(-0.5 * d * d) + (i === j ? jitter : 0);
    }),
  );

  if (observations.length === 0) {
    const std = K.map((row, i) => Math.sqrt(row[i]));
    return {
      grid,
      mean: new Array<number>(gridSize).fill(0),
      std,
      bestValue: (low + high) / 2,
      bestIndex: Math.floor(gridSize / 2),
      credibleLow: low,
      credibleHigh: high,
    };
  }

  const Kinv = invertSPD(K);
  const mapped = observations.map((obs) => {
    const iA = nearestGridIndex(grid, obs.a);
    const iB = nearestGridIndex(grid, obs.b);
    const baseBeta = CONFIDENCE_BETA[obs.confidence];
    const scale = 0.5 + 0.5 * Math.max(0, Math.min(1, obs.strength));
    return { iA, iB, winner: obs.winner, beta: baseBeta * scale };
  });

  // Newton-Raphson for MAP f
  let f = new Array<number>(gridSize).fill(0);

  for (let iter = 0; iter < 15; iter++) {
    const grad = new Array<number>(gridSize).fill(0);
    const H: number[][] = Kinv.map((row) => row.slice());

    // Prior gradient: -Kinv * f
    for (let i = 0; i < gridSize; i++) {
      let s = 0;
      for (let j = 0; j < gridSize; j++) {
        s += Kinv[i][j] * f[j];
      }
      grad[i] = -s;
    }

    // Likelihood gradient & negative Hessian
    for (const { iA, iB, winner, beta } of mapped) {
      if (iA === iB) continue;
      if (winner === 'B' || winner === 'A') {
        const winIdx = winner === 'B' ? iB : iA;
        const loseIdx = winner === 'B' ? iA : iB;
        const z = beta * (f[winIdx] - f[loseIdx]);
        const p = sigmoid(z);
        const g = beta * (1 - p);
        const w = beta * beta * p * (1 - p);

        grad[winIdx] += g;
        grad[loseIdx] -= g;
        H[winIdx][winIdx] += w;
        H[loseIdx][loseIdx] += w;
        H[winIdx][loseIdx] -= w;
        H[loseIdx][winIdx] -= w;
      } else {
        // Tie: log sigma(beta*(fB - fA)) + log sigma(beta*(fA - fB))
        const z = beta * (f[iB] - f[iA]);
        const p = sigmoid(z);
        const g = beta * (1 - 2 * p);
        const w = 2 * beta * beta * p * (1 - p);

        grad[iB] += g;
        grad[iA] -= g;
        H[iB][iB] += w;
        H[iA][iA] += w;
        H[iB][iA] -= w;
        H[iA][iB] -= w;
      }
    }

    const Hinv = invertSPD(H);
    let maxStep = 0;
    const nextF = f.slice();
    for (let i = 0; i < gridSize; i++) {
      let step = 0;
      for (let j = 0; j < gridSize; j++) {
        step += Hinv[i][j] * grad[j];
      }
      nextF[i] += step;
      if (Math.abs(step) > maxStep) maxStep = Math.abs(step);
    }
    f = nextF;
    if (maxStep < 1e-4) break;
  }

  // Final posterior covariance Sigma = (Kinv + W)^-1
  const Hfinal: number[][] = Kinv.map((row) => row.slice());
  for (const { iA, iB, winner, beta } of mapped) {
    if (iA === iB) continue;
    const z = beta * (f[iB] - f[iA]);
    const p = sigmoid(z);
    const w = (winner === 'tie' ? 2 : 1) * beta * beta * p * (1 - p);
    Hfinal[iB][iB] += w;
    Hfinal[iA][iA] += w;
    Hfinal[iB][iA] -= w;
    Hfinal[iA][iB] -= w;
  }
  const Sigma = invertSPD(Hfinal);
  const std = Sigma.map((row, i) => Math.sqrt(Math.max(1e-8, row[i])));

  let bestIndex = 0;
  for (let i = 1; i < gridSize; i++) {
    if (f[i] > f[bestIndex]) bestIndex = i;
  }

  // Credible interval: contiguous region around bestIndex where mean + std >= bestMean
  const threshold = f[bestIndex] - std[bestIndex] * 0.75;
  let leftIdx = bestIndex;
  while (leftIdx > 0 && f[leftIdx - 1] + std[leftIdx - 1] * 0.5 >= threshold) {
    leftIdx -= 1;
  }
  let rightIdx = bestIndex;
  while (
    rightIdx < gridSize - 1 &&
    f[rightIdx + 1] + std[rightIdx + 1] * 0.5 >= threshold
  ) {
    rightIdx += 1;
  }

  return {
    grid,
    mean: f,
    std,
    bestValue: grid[bestIndex],
    bestIndex,
    credibleLow: grid[leftIdx],
    credibleHigh: grid[rightIdx],
  };
}

/**
 * Selects the next challenger point by maximizing Expected Improvement (EI)
 * while maintaining minimum separation from the incumbent point.
 */
export function selectNextChallenger(
  posterior: GPPosterior,
  incumbentValue: number,
  minSeparation: number,
): number {
  const { grid, mean, std, bestIndex } = posterior;
  const fBest = mean[bestIndex];

  let bestScore = -Infinity;
  let chosen = grid[0];

  for (let i = 0; i < grid.length; i++) {
    if (Math.abs(grid[i] - incumbentValue) < minSeparation) continue;
    const s = std[i];
    const z = (mean[i] - fBest) / Math.max(1e-6, s);
    const ei = (mean[i] - fBest) * normalCdf(z) + s * normalPdf(z);
    if (ei > bestScore) {
      bestScore = ei;
      chosen = grid[i];
    }
  }

  return chosen;
}
