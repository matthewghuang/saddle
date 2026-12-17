import {
  denormalizePoint3D,
  fitPreferentialGP3D,
  selectNextChallenger3D,
  type AxisLock3D,
  type ComparisonWinner,
  type Observation3D,
  type SaddleBounds3D,
  type SaddlePoint3D,
} from './pbo3d';

const PHI = (Math.sqrt(5) - 1) / 2;

export interface Saddle3DNode {
  id: string;
  coords: SaddlePoint3D;
  reused: boolean;
}

export interface Saddle3DRecord {
  iteration: number;
  pointA: Saddle3DNode;
  pointB: Saddle3DNode;
  winner: ComparisonWinner;
  timestamp: number;
}

export interface Saddle3DSession {
  id: string;
  bounds: SaddleBounds3D;
  locked: AxisLock3D;
  iteration: number;
  pointA: Saddle3DNode;
  pointB: Saddle3DNode;
  bestEstimate: SaddlePoint3D;
  finishedEarly: boolean;
  referenceLineY: number;
  history: Saddle3DRecord[];
  createdAt: number;
}

let nodeCounter = 0;

function makeNode(coords: SaddlePoint3D, reused: boolean): Saddle3DNode {
  nodeCounter += 1;
  return {
    id: `pt3d-${Date.now()}-${nodeCounter}`,
    coords,
    reused,
  };
}

function historyToObs3D(history: Saddle3DRecord[]): Observation3D[] {
  return history.map((rec) => ({
    a: rec.pointA.coords,
    b: rec.pointB.coords,
    winner: rec.winner,
  }));
}

export function createSaddle3DSession(
  bounds: SaddleBounds3D,
  locked: AxisLock3D = { height: false, setback: false, tilt: false },
  startPoint?: Partial<SaddlePoint3D>,
): Saddle3DSession {
  if (locked.height && locked.setback && locked.tilt) {
    throw new Error('Select at least one dimension to optimize.');
  }
  if (
    (!locked.height && bounds.height[0] >= bounds.height[1]) ||
    (!locked.setback && bounds.setback[0] >= bounds.setback[1]) ||
    (!locked.tilt && bounds.tilt[0] >= bounds.tilt[1])
  ) {
    throw new Error('Each active axis minimum must be less than its maximum.');
  }

  const axes: (keyof SaddlePoint3D)[] = ['height', 'setback', 'tilt'];
  for (const axis of axes) {
    const startVal = startPoint?.[axis];
    if (startVal !== undefined) {
      if (!Number.isFinite(startVal)) {
        throw new Error(`Starting ${axis} must be a valid number.`);
      }
      const [lo, hi] = bounds[axis];
      if (!locked[axis] && (startVal < lo || startVal > hi)) {
        throw new Error(`Starting ${axis} must be within its min and max bounds.`);
      }
    }
  }

  const defaultA = denormalizePoint3D(
    [
      locked.height ? 0.5 : 1 - PHI,
      locked.setback ? 0.5 : 1 - PHI,
      locked.tilt ? 0.5 : 1 - PHI,
    ],
    bounds,
  );
  const aCoords: SaddlePoint3D = {
    height: startPoint?.height ?? defaultA.height,
    setback: startPoint?.setback ?? defaultA.setback,
    tilt: startPoint?.tilt ?? defaultA.tilt,
  };

  const bNorm = (axis: keyof SaddlePoint3D): number => {
    if (locked[axis]) return 0.5;
    const startVal = startPoint?.[axis];
    if (startVal === undefined) return PHI;
    const [lo, hi] = bounds[axis];
    const uA = (startVal - lo) / (hi - lo);
    return uA <= 0.5 ? PHI : 1 - PHI;
  };

  const defaultB = denormalizePoint3D(
    [bNorm('height'), bNorm('setback'), bNorm('tilt')],
    bounds,
  );
  const bCoords: SaddlePoint3D = {
    height: locked.height ? aCoords.height : defaultB.height,
    setback: locked.setback ? aCoords.setback : defaultB.setback,
    tilt: locked.tilt ? aCoords.tilt : defaultB.tilt,
  };
  const mid = denormalizePoint3D([0.5, 0.5, 0.5], bounds);

  return {
    id: `session3d-${Date.now()}`,
    bounds,
    locked: { ...locked },
    iteration: 1,
    pointA: makeNode(aCoords, false),
    pointB: makeNode(bCoords, false),
    bestEstimate: mid,
    finishedEarly: false,
    referenceLineY: 0.45,
    history: [],
    createdAt: Date.now(),
  };
}

export function advanceSaddle3D(
  session: Saddle3DSession,
  winner: ComparisonWinner,
): Saddle3DSession {
  const record: Saddle3DRecord = {
    iteration: session.iteration,
    pointA: session.pointA,
    pointB: session.pointB,
    winner,
    timestamp: Date.now(),
  };

  const nextHistory = [...session.history, record];
  const model = fitPreferentialGP3D(session.bounds, historyToObs3D(nextHistory));

  const incumbent: Saddle3DNode =
    winner === 'B'
      ? { ...session.pointB, reused: true }
      : { ...session.pointA, reused: true };

  const challengerCoords = selectNextChallenger3D(
    model,
    incumbent.coords,
    session.locked,
  );
  const challenger = makeNode(challengerCoords, false);

  return {
    ...session,
    iteration: session.iteration + 1,
    pointA: incumbent,
    pointB: challenger,
    bestEstimate: model.bestPoint,
    history: nextHistory,
  };
}

export function undoSaddle3D(session: Saddle3DSession): Saddle3DSession {
  if (session.history.length === 0) return session;
  const last = session.history[session.history.length - 1];
  const prevHistory = session.history.slice(0, -1);
  const model = fitPreferentialGP3D(session.bounds, historyToObs3D(prevHistory));

  return {
    ...session,
    iteration: last.iteration,
    pointA: last.pointA,
    pointB: last.pointB,
    bestEstimate: model.bestPoint,
    finishedEarly: false,
    history: prevHistory,
  };
}
