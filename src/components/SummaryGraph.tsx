import React, { useMemo, useRef, useState } from 'react';
import {
  fitPreferentialGP3D,
  normalizePoint3D,
  predictGP3D,
  type AxisLock3D,
  type GPModel3D,
  type Observation3D,
  type SaddlePoint3D,
} from '../domain/pbo3d';
import type { Saddle3DSession } from '../domain/saddle3dSession';

interface SummaryGraphProps {
  session: Saddle3DSession;
}

type AxisKey = keyof AxisLock3D;

const AXIS_META: Record<AxisKey, { label: string; unit: string; index: 0 | 1 | 2 }> = {
  height: { label: 'Height', unit: 'mm', index: 0 },
  setback: { label: 'Setback', unit: 'mm', index: 1 },
  tilt: { label: 'Tilt', unit: '°', index: 2 },
};

interface TestedPoint {
  id: string;
  coords: SaddlePoint3D;
  won: boolean;
}

function collectTestedPoints(session: Saddle3DSession): TestedPoint[] {
  const map = new Map<string, TestedPoint>();
  for (const rec of session.history) {
    const aWon = rec.winner === 'A';
    const bWon = rec.winner === 'B';
    const prevA = map.get(rec.pointA.id);
    map.set(rec.pointA.id, {
      id: rec.pointA.id,
      coords: rec.pointA.coords,
      won: (prevA?.won ?? false) || aWon,
    });
    const prevB = map.get(rec.pointB.id);
    map.set(rec.pointB.id, {
      id: rec.pointB.id,
      coords: rec.pointB.coords,
      won: (prevB?.won ?? false) || bWon,
    });
  }
  return Array.from(map.values());
}

function heatColor(t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  if (clamped < 0.5) {
    const k = clamped * 2;
    const r = Math.round(27 + (14 - 27) * k);
    const g = Math.round(39 + (165 - 39) * k);
    const b = Math.round(66 + (233 - 66) * k);
    return `rgb(${r}, ${g}, ${b})`;
  }
  const k = (clamped - 0.5) * 2;
  const r = Math.round(14 + (34 - 14) * k);
  const g = Math.round(165 + (197 - 165) * k);
  const b = Math.round(233 + (94 - 233) * k);
  return `rgb(${r}, ${g}, ${b})`;
}

const Graph1D: React.FC<{
  session: Saddle3DSession;
  model: GPModel3D;
  axis: AxisKey;
  tested: TestedPoint[];
}> = ({ session, model, axis, tested }) => {
  const meta = AXIS_META[axis];
  const [lo, hi] = session.bounds[axis];
  const bestU = normalizePoint3D(session.bestEstimate, session.bounds);

  const samples = useMemo(() => {
    const n = 40;
    const pts: Array<{ t: number; mean: number; std: number }> = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const u: [number, number, number] = [...bestU];
      u[meta.index] = t;
      const pred = predictGP3D(model, u);
      pts.push({ t, mean: pred.mean, std: pred.std });
    }
    return pts;
  }, [model, bestU, meta.index]);

  const W = 440;
  const H = 200;
  const padL = 36;
  const padR = 20;
  const padT = 18;
  const padB = 42;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  let yMin = Infinity;
  let yMax = -Infinity;
  for (const s of samples) {
    yMin = Math.min(yMin, s.mean - s.std);
    yMax = Math.max(yMax, s.mean + s.std);
  }
  if (!Number.isFinite(yMin) || yMax - yMin < 1e-4) {
    yMin = -1;
    yMax = 1;
  }

  const toX = (t: number) => padL + Math.max(0, Math.min(1, t)) * plotW;
  const toY = (v: number) => padT + (1 - (v - yMin) / (yMax - yMin)) * plotH;

  const meanPath = samples
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${toX(s.t).toFixed(1)} ${toY(s.mean).toFixed(1)}`)
    .join(' ');

  const upper = samples.map((s) => `${toX(s.t).toFixed(1)},${toY(s.mean + s.std).toFixed(1)}`);
  const lower = [...samples]
    .reverse()
    .map((s) => `${toX(s.t).toFixed(1)},${toY(s.mean - s.std).toFixed(1)}`);
  const bandPoints = [...upper, ...lower].join(' ');

  const bestT = bestU[meta.index];
  const bestPred = predictGP3D(model, bestU);
  const bestX = toX(bestT);
  const bestY = toY(bestPred.mean);

  return (
    <svg
      className="summary-graph-svg"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`1D saddle preference graph for ${meta.label}`}
    >
      <rect
        x={padL}
        y={padT}
        width={plotW}
        height={plotH}
        rx={6}
        fill="var(--surface-2)"
        stroke="var(--border)"
      />
      <polygon points={bandPoints} fill="rgba(56, 189, 248, 0.18)" />
      <path d={meanPath} fill="none" stroke="var(--accent)" strokeWidth={2.5} />

      <line
        x1={bestX}
        y1={padT}
        x2={bestX}
        y2={padT + plotH}
        stroke="var(--success)"
        strokeWidth={1.5}
        strokeDasharray="4 3"
      />

      {tested.map((pt) => {
        const u = normalizePoint3D(pt.coords, session.bounds);
        const pred = predictGP3D(model, u);
        return (
          <circle
            key={pt.id}
            cx={toX(u[meta.index])}
            cy={toY(pred.mean)}
            r={4}
            fill={pt.won ? 'var(--accent-a)' : 'var(--muted)'}
            stroke="var(--surface)"
            strokeWidth={1.2}
          />
        );
      })}

      <circle
        cx={bestX}
        cy={bestY}
        r={6}
        fill="var(--success)"
        stroke="var(--text)"
        strokeWidth={2}
      />

      <text x={padL} y={H - 22} fill="var(--muted)" fontSize={11} textAnchor="start">
        {lo}
      </text>
      <text x={padL + plotW / 2} y={H - 22} fill="var(--text)" fontSize={12} fontWeight={600} textAnchor="middle">
        {meta.label} ({meta.unit})
      </text>
      <text x={padL + plotW} y={H - 22} fill="var(--muted)" fontSize={11} textAnchor="end">
        {hi}
      </text>
      <text x={14} y={padT + plotH / 2} fill="var(--muted)" fontSize={11} textAnchor="middle" transform={`rotate(-90 14 ${padT + plotH / 2})`}>
        Preference
      </text>
    </svg>
  );
};

const Graph2D: React.FC<{
  session: Saddle3DSession;
  model: GPModel3D;
  axisX: AxisKey;
  axisY: AxisKey;
  tested: TestedPoint[];
}> = ({ session, model, axisX, axisY, tested }) => {
  const metaX = AXIS_META[axisX];
  const metaY = AXIS_META[axisY];
  const [xLo, xHi] = session.bounds[axisX];
  const [yLo, yHi] = session.bounds[axisY];
  const bestU = normalizePoint3D(session.bestEstimate, session.bounds);

  const N = 16;
  const cells = useMemo(() => {
    const grid: Array<{ ix: number; iy: number; mean: number }> = [];
    let minVal = Infinity;
    let maxVal = -Infinity;
    for (let iy = 0; iy < N; iy++) {
      for (let ix = 0; ix < N; ix++) {
        const u: [number, number, number] = [...bestU];
        u[metaX.index] = (ix + 0.5) / N;
        u[metaY.index] = (iy + 0.5) / N;
        const { mean } = predictGP3D(model, u);
        minVal = Math.min(minVal, mean);
        maxVal = Math.max(maxVal, mean);
        grid.push({ ix, iy, mean });
      }
    }
    const span = maxVal - minVal > 1e-5 ? maxVal - minVal : 1;
    return grid.map((c) => ({ ...c, norm: (c.mean - minVal) / span }));
  }, [model, bestU, metaX.index, metaY.index]);

  const W = 440;
  const H = 260;
  const padL = 54;
  const padR = 20;
  const padT = 16;
  const padB = 42;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const cellW = plotW / N;
  const cellH = plotH / N;

  const toX = (t: number) => padL + Math.max(0, Math.min(1, t)) * plotW;
  const toY = (t: number) => padT + (1 - Math.max(0, Math.min(1, t))) * plotH;

  return (
    <svg
      className="summary-graph-svg"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`2D saddle preference graph for ${metaX.label} and ${metaY.label}`}
    >
      {cells.map((c) => (
        <rect
          key={`${c.ix}-${c.iy}`}
          x={padL + c.ix * cellW}
          y={padT + (N - 1 - c.iy) * cellH}
          width={cellW + 0.5}
          height={cellH + 0.5}
          fill={heatColor(c.norm)}
        />
      ))}

      <rect
        x={padL}
        y={padT}
        width={plotW}
        height={plotH}
        fill="none"
        stroke="var(--border)"
        strokeWidth={1.2}
      />

      {tested.map((pt) => {
        const u = normalizePoint3D(pt.coords, session.bounds);
        return (
          <circle
            key={pt.id}
            cx={toX(u[metaX.index])}
            cy={toY(u[metaY.index])}
            r={4.5}
            fill={pt.won ? 'var(--accent-a)' : 'var(--text)'}
            fillOpacity={pt.won ? 0.95 : 0.65}
            stroke="var(--bg)"
            strokeWidth={1.3}
          />
        );
      })}

      <circle
        cx={toX(bestU[metaX.index])}
        cy={toY(bestU[metaY.index])}
        r={7}
        fill="var(--success)"
        stroke="var(--text)"
        strokeWidth={2.2}
      />

      <text x={padL} y={H - 22} fill="var(--muted)" fontSize={11} textAnchor="start">
        {xLo}
      </text>
      <text x={padL + plotW / 2} y={H - 22} fill="var(--text)" fontSize={12} fontWeight={600} textAnchor="middle">
        {metaX.label} ({metaX.unit})
      </text>
      <text x={padL + plotW} y={H - 22} fill="var(--muted)" fontSize={11} textAnchor="end">
        {xHi}
      </text>

      <text x={padL - 8} y={padT + plotH} fill="var(--muted)" fontSize={11} textAnchor="end">
        {yLo}
      </text>
      <text x={padL - 8} y={padT + 10} fill="var(--muted)" fontSize={11} textAnchor="end">
        {yHi}
      </text>
      <text
        x={15}
        y={padT + plotH / 2}
        fill="var(--text)"
        fontSize={12}
        fontWeight={600}
        textAnchor="middle"
        transform={`rotate(-90 15 ${padT + plotH / 2})`}
      >
        {metaY.label} ({metaY.unit})
      </text>
    </svg>
  );
};

const Graph3D: React.FC<{
  session: Saddle3DSession;
  tested: TestedPoint[];
}> = ({ session, tested }) => {
  const [yaw, setYaw] = useState(-0.65);
  const [pitch, setPitch] = useState(0.45);
  const dragRef = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);

  const W = 440;
  const H = 270;
  const cx = W / 2;
  const cy = H / 2 + 10;
  const scale = 135;

  const project = (u: [number, number, number]): { x: number; y: number; depth: number } => {
    const x0 = u[0] - 0.5;
    const y0 = u[1] - 0.5;
    const z0 = u[2] - 0.5;

    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const x1 = x0 * cosY - y0 * sinY;
    const y1 = x0 * sinY + y0 * cosY;

    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);
    const y2 = y1 * cosP - z0 * sinP;
    const z2 = y1 * sinP + z0 * cosP;

    return {
      x: cx + x1 * scale,
      y: cy - z2 * scale,
      depth: y2,
    };
  };

  const corners: Array<[number, number, number]> = [
    [0, 0, 0],
    [1, 0, 0],
    [1, 1, 0],
    [0, 1, 0],
    [0, 0, 1],
    [1, 0, 1],
    [1, 1, 1],
    [0, 1, 1],
  ];
  const edges: Array<[number, number]> = [
    [0, 1], [1, 2], [2, 3], [3, 0],
    [4, 5], [5, 6], [6, 7], [7, 4],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];

  const projectedCorners = corners.map(project);
  const bestU = normalizePoint3D(session.bestEstimate, session.bounds);
  const bestProj = project(bestU);
  const bestFloor = project([bestU[0], bestU[1], 0]);

  const hLabelPos = project([0.5, -0.16, 0]);
  const sLabelPos = project([1.16, 0.5, 0]);
  const tLabelPos = project([-0.14, 0, 0.5]);

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = { x: e.clientX, y: e.clientY, yaw, pitch };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    setYaw(dragRef.current.yaw + dx * 0.01);
    setPitch(Math.max(-1.2, Math.min(1.2, dragRef.current.pitch + dy * 0.01)));
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const sortedTested = tested
    .map((pt) => {
      const u = normalizePoint3D(pt.coords, session.bounds);
      return {
        ...pt,
        proj: project(u),
        floor: project([u[0], u[1], 0]),
      };
    })
    .sort((a, b) => a.proj.depth - b.proj.depth);

  return (
    <svg
      className="summary-graph-svg summary-graph-3d"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label="3D saddle preference graph for Height, Setback, and Tilt"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
    >
      {edges.map(([i, j]) => (
        <line
          key={`${i}-${j}`}
          x1={projectedCorners[i].x}
          y1={projectedCorners[i].y}
          x2={projectedCorners[j].x}
          y2={projectedCorners[j].y}
          stroke="var(--border)"
          strokeWidth={1.2}
        />
      ))}

      {sortedTested.map((pt) => (
        <g key={pt.id}>
          <line
            x1={pt.floor.x}
            y1={pt.floor.y}
            x2={pt.proj.x}
            y2={pt.proj.y}
            stroke="var(--border)"
            strokeWidth={1}
            strokeDasharray="2 2"
          />
          <circle
            cx={pt.proj.x}
            cy={pt.proj.y}
            r={4.5}
            fill={pt.won ? 'var(--accent-a)' : 'var(--muted)'}
            stroke="var(--bg)"
            strokeWidth={1.2}
          />
        </g>
      ))}

      <line
        x1={bestFloor.x}
        y1={bestFloor.y}
        x2={bestProj.x}
        y2={bestProj.y}
        stroke="var(--success)"
        strokeWidth={1.6}
        strokeDasharray="3 2"
      />
      <circle
        cx={bestProj.x}
        cy={bestProj.y}
        r={7}
        fill="var(--success)"
        stroke="var(--text)"
        strokeWidth={2}
      />

      <text x={hLabelPos.x} y={hLabelPos.y} fill="var(--text)" fontSize={11} fontWeight={600} textAnchor="middle">
        Height ({session.bounds.height[0]}–{session.bounds.height[1]})
      </text>
      <text x={sLabelPos.x} y={sLabelPos.y} fill="var(--text)" fontSize={11} fontWeight={600} textAnchor="middle">
        Setback ({session.bounds.setback[0]}–{session.bounds.setback[1]})
      </text>
      <text x={tLabelPos.x} y={tLabelPos.y} fill="var(--text)" fontSize={11} fontWeight={600} textAnchor="middle">
        Tilt ({session.bounds.tilt[0]}–{session.bounds.tilt[1]}°)
      </text>
    </svg>
  );
};

export const SummaryGraph: React.FC<SummaryGraphProps> = ({ session }) => {
  const activeAxes = (['height', 'setback', 'tilt'] as AxisKey[]).filter(
    (k) => !session.locked[k],
  );

  const model = useMemo(() => {
    const obs: Observation3D[] = session.history.map((rec) => ({
      a: rec.pointA.coords,
      b: rec.pointB.coords,
      winner: rec.winner,
    }));
    return fitPreferentialGP3D(session.bounds, obs);
  }, [session.bounds, session.history]);

  const tested = useMemo(() => collectTestedPoints(session), [session]);

  const dims = activeAxes.length;
  const title =
    dims === 1
      ? '1D Preference Curve'
      : dims === 2
        ? '2D Preference Map'
        : '3D Search Space';

  return (
    <div className="summary-graph-block">
      <div className="summary-graph-header">
        <h3>{title}</h3>
        {dims === 3 && <span className="muted-xs">Drag to rotate</span>}
      </div>

      {dims === 1 && (
        <Graph1D
          session={session}
          model={model}
          axis={activeAxes[0]}
          tested={tested}
        />
      )}
      {dims === 2 && (
        <Graph2D
          session={session}
          model={model}
          axisX={activeAxes[0]}
          axisY={activeAxes[1]}
          tested={tested}
        />
      )}
      {dims >= 3 && <Graph3D session={session} tested={tested} />}

      <div className="summary-graph-legend">
        <span className="legend-item">
          <span className="legend-dot legend-dot-best" /> Best estimate
        </span>
        <span className="legend-item">
          <span className="legend-dot legend-dot-won" /> Preferred
        </span>
        <span className="legend-item">
          <span className="legend-dot legend-dot-tested" /> Tested
        </span>
      </div>
    </div>
  );
};
