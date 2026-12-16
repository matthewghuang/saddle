export interface SaddlePoint3D {
  height: number; // mm
  setback: number; // mm
  tilt: number; // degrees (negative = nose down)
}

export interface SaddleBounds3D {
  height: [number, number];
  setback: [number, number];
  tilt: [number, number];
}

export interface AxisLock3D {
  height: boolean;
  setback: boolean;
  tilt: boolean;
}

export type ComparisonWinner = 'A' | 'B' | 'tie';

export interface Observation3D {
  a: SaddlePoint3D;
  b: SaddlePoint3D;
  winner: ComparisonWinner;
}

export interface GPModel3D {
  bounds: SaddleBounds3D;
  points: [number, number, number][]; // normalized [0, 1]^3
  f: number[];
  Kinv: number[][];
  Hinv: number[][];
  bestPoint: SaddlePoint3D;
  bestMean: number;
}

const BETA = 2.4;
const LENGTHSCALE = 0.36;
const JITTER = 1e-3;

function sigmoid(z: number): number {
  if (z >= 0) {
    const e = Math.exp(-z);
    return 1 / (1 + e);
  }
  const e = Math.exp(z);
  return e / (1 + e);
}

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

function invertSPD(A: number[][]): number[][] {
  const n = A.length;
  const L: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let sum = A[i][j];
      for (let k = 0; k < j; k++) sum -= L[i][k] * L[j][k];
      L[i][j] = i === j ? Math.sqrt(Math.max(1e-10, sum)) : sum / L[j][j];
    }
  }
  const invL: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++) {
    invL[i][i] = 1 / L[i][i];
    for (let j = i + 1; j < n; j++) {
      let sum = 0;
      for (let k = i; k < j; k++) sum -= L[j][k] * invL[k][i];
      invL[j][i] = sum / L[j][j];
    }
  }
  const inv: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = i; j < n; j++) {
      let sum = 0;
      for (let k = j; k < n; k++) sum += invL[k][i] * invL[k][j];
      inv[i][j] = sum;
      inv[j][i] = sum;
    }
  }
  return inv;
}

export function normalizePoint3D(
  p: SaddlePoint3D,
  bounds: SaddleBounds3D,
): [number, number, number] {
  const norm = (val: number, [lo, hi]: [number, number]) =>
    hi > lo ? (val - lo) / (hi - lo) : 0.5;
  return [
    norm(p.height, bounds.height),
    norm(p.setback, bounds.setback),
    norm(p.tilt, bounds.tilt),
  ];
}

export function denormalizePoint3D(
  u: [number, number, number],
  bounds: SaddleBounds3D,
): SaddlePoint3D {
  const denorm = (t: number, [lo, hi]: [number, number]) =>
    Math.round((lo + t * (hi - lo)) * 2) / 2;
  return {
    height: denorm(u[0], bounds.height),
    setback: denorm(u[1], bounds.setback),
    tilt: denorm(u[2], bounds.tilt),
  };
}

function rbfKernel(a: [number, number, number], b: [number, number, number]): number {
  const d0 = (a[0] - b[0]) / LENGTHSCALE;
  const d1 = (a[1] - b[1]) / LENGTHSCALE;
  const d2 = (a[2] - b[2]) / LENGTHSCALE;
  return Math.exp(-0.5 * (d0 * d0 + d1 * d1 + d2 * d2));
}

function halton(index: number, base: number): number {
  let result = 0;
  let f = 1 / base;
  let i = index;
  while (i > 0) {
    result += f * (i % base);
    i = Math.floor(i / base);
    f /= base;
  }
  return result;
}

export function fitPreferentialGP3D(
  bounds: SaddleBounds3D,
  observations: Observation3D[],
): GPModel3D {
  if (observations.length === 0) {
    return {
      bounds,
      points: [],
      f: [],
      Kinv: [],
      Hinv: [],
      bestPoint: denormalizePoint3D([0.5, 0.5, 0.5], bounds),
      bestMean: 0,
    };
  }

  const points: [number, number, number][] = [];
  const findOrAdd = (p: SaddlePoint3D): number => {
    const u = normalizePoint3D(p, bounds);
    for (let i = 0; i < points.length; i++) {
      const dist = Math.hypot(
        points[i][0] - u[0],
        points[i][1] - u[1],
        points[i][2] - u[2],
      );
      if (dist < 1e-4) return i;
    }
    points.push(u);
    return points.length - 1;
  };

  const mapped = observations.map((obs) => ({
    iA: findOrAdd(obs.a),
    iB: findOrAdd(obs.b),
    winner: obs.winner,
  }));

  const m = points.length;
  const K: number[][] = Array.from({ length: m }, (_, i) =>
    Array.from({ length: m }, (_, j) => rbfKernel(points[i], points[j]) + (i === j ? JITTER : 0)),
  );
  const Kinv = invertSPD(K);

  let f = new Array<number>(m).fill(0);
  for (let iter = 0; iter < 15; iter++) {
    const grad = new Array<number>(m).fill(0);
    const H: number[][] = Kinv.map((row) => row.slice());

    for (let i = 0; i < m; i++) {
      let s = 0;
      for (let j = 0; j < m; j++) s += Kinv[i][j] * f[j];
      grad[i] = -s;
    }

    for (const { iA, iB, winner } of mapped) {
      if (iA === iB) continue;
      if (winner === 'B' || winner === 'A') {
        const winIdx = winner === 'B' ? iB : iA;
        const loseIdx = winner === 'B' ? iA : iB;
        const p = sigmoid(BETA * (f[winIdx] - f[loseIdx]));
        const g = BETA * (1 - p);
        const w = BETA * BETA * p * (1 - p);
        grad[winIdx] += g;
        grad[loseIdx] -= g;
        H[winIdx][winIdx] += w;
        H[loseIdx][loseIdx] += w;
        H[winIdx][loseIdx] -= w;
        H[loseIdx][winIdx] -= w;
      } else {
        const p = sigmoid(BETA * (f[iB] - f[iA]));
        const g = BETA * (1 - 2 * p);
        const w = 2 * BETA * BETA * p * (1 - p);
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
    for (let i = 0; i < m; i++) {
      let step = 0;
      for (let j = 0; j < m; j++) step += Hinv[i][j] * grad[j];
      nextF[i] += step;
      if (Math.abs(step) > maxStep) maxStep = Math.abs(step);
    }
    f = nextF;
    if (maxStep < 1e-4) break;
  }

  const Hfinal: number[][] = Kinv.map((row) => row.slice());
  for (const { iA, iB, winner } of mapped) {
    if (iA === iB) continue;
    const p = sigmoid(BETA * (f[iB] - f[iA]));
    const w = (winner === 'tie' ? 2 : 1) * BETA * BETA * p * (1 - p);
    Hfinal[iB][iB] += w;
    Hfinal[iA][iA] += w;
    Hfinal[iB][iA] -= w;
    Hfinal[iA][iB] -= w;
  }
  const Hinv = invertSPD(Hfinal);

  let bestIdx = 0;
  for (let i = 1; i < m; i++) {
    if (f[i] > f[bestIdx]) bestIdx = i;
  }

  return {
    bounds,
    points,
    f,
    Kinv,
    Hinv,
    bestPoint: denormalizePoint3D(points[bestIdx], bounds),
    bestMean: f[bestIdx],
  };
}

export function predictGP3D(
  model: GPModel3D,
  u: [number, number, number],
): { mean: number; std: number } {
  const m = model.points.length;
  if (m === 0) return { mean: 0, std: 1 };

  const kStar = model.points.map((pt) => rbfKernel(u, pt));
  let mean = 0;
  const KinvK = new Array<number>(m).fill(0);
  for (let i = 0; i < m; i++) {
    let kf = 0;
    let kk = 0;
    for (let j = 0; j < m; j++) {
      kf += model.Kinv[i][j] * model.f[j];
      kk += model.Kinv[i][j] * kStar[j];
    }
    mean += kStar[i] * kf;
    KinvK[i] = kk;
  }

  let vPrior = 1 + JITTER;
  for (let i = 0; i < m; i++) vPrior -= kStar[i] * KinvK[i];
  let vPost = 0;
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < m; j++) {
      vPost += KinvK[i] * model.Hinv[i][j] * KinvK[j];
    }
  }
  return { mean, std: Math.sqrt(Math.max(1e-6, vPrior + vPost)) };
}

export function selectNextChallenger3D(
  model: GPModel3D,
  incumbent: SaddlePoint3D,
  locked: AxisLock3D,
  numCandidates = 350,
): SaddlePoint3D {
  if (locked.height && locked.setback && locked.tilt) {
    return incumbent;
  }

  const incU = normalizePoint3D(incumbent, model.bounds);
  let bestEI = -Infinity;
  let bestU: [number, number, number] = incU;

  for (let i = 1; i <= numCandidates; i++) {
    const u: [number, number, number] = [
      locked.height ? incU[0] : halton(i, 2),
      locked.setback ? incU[1] : halton(i, 3),
      locked.tilt ? incU[2] : halton(i, 5),
    ];

    const dist = Math.hypot(u[0] - incU[0], u[1] - incU[1], u[2] - incU[2]);
    if (dist < 0.08) continue;

    const { mean, std } = predictGP3D(model, u);
    const z = (mean - model.bestMean) / Math.max(1e-6, std);
    const ei = (mean - model.bestMean) * normalCdf(z) + std * normalPdf(z);
    if (ei > bestEI) {
      bestEI = ei;
      bestU = u;
    }
  }

  return denormalizePoint3D(bestU, model.bounds);
}

export function formatSaddle3D(p: SaddlePoint3D, locked?: AxisLock3D): string {
  const parts: string[] = [];
  if (!locked?.height) parts.push(`H ${p.height.toFixed(1)}mm`);
  if (!locked?.setback) parts.push(`S ${p.setback.toFixed(1)}mm`);
  if (!locked?.tilt) {
    const sign = p.tilt > 0 ? '+' : '';
    parts.push(`T ${sign}${p.tilt.toFixed(1)}°`);
  }
  return parts.length > 0 ? parts.join(' · ') : `H ${p.height.toFixed(1)}mm`;
}

export function formatSaddleDelta(
  from: SaddlePoint3D,
  to: SaddlePoint3D,
  locked?: AxisLock3D,
): string | null {
  const parts: string[] = [];
  if (!locked?.height) {
    const dh = Math.round((to.height - from.height) * 10) / 10;
    if (dh !== 0) parts.push(`${dh > 0 ? '↑' : '↓'} ${dh > 0 ? '+' : ''}${dh.toFixed(1)}mm`);
  }
  if (!locked?.setback) {
    const ds = Math.round((to.setback - from.setback) * 10) / 10;
    if (ds !== 0) parts.push(`${ds > 0 ? 'Back' : 'Fwd'} ${ds > 0 ? '+' : ''}${ds.toFixed(1)}mm`);
  }
  if (!locked?.tilt) {
    const dt = Math.round((to.tilt - from.tilt) * 10) / 10;
    if (dt !== 0) parts.push(`Tilt ${dt > 0 ? '+' : ''}${dt.toFixed(1)}°`);
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}
