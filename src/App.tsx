import React, { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  formatSaddle3D,
  formatSaddleDelta,
  type AxisLock3D,
  type ComparisonWinner,
  type SaddleBounds3D,
  type SaddlePoint3D,
} from './domain/pbo3d';
import {
  advanceSaddle3D,
  createSaddle3DSession,
  undoSaddle3D,
  type Saddle3DSession,
} from './domain/saddle3dSession';
import {
  clearAllMedia,
  loadSetbackMedia,
  saveSetbackMedia,
  type SetbackMedia,
} from './storage/mediaStore';
import { loadSession3D, saveSession3D } from './storage/preferences';
import { MediaEditor } from './components/MediaEditor';
import { OptometristPicker } from './components/OptometristPicker';
import { Saddle3DPanel } from './components/Saddle3DPanel';
import { SetupView } from './components/SetupView';
import { SideBySideCompare } from './components/SideBySideCompare';
import { Summary3DView } from './components/Summary3DView';

export const App: React.FC = () => {
  const [session, setSession] = useState<Saddle3DSession | null>(() =>
    loadSession3D(),
  );
  const [choice, setChoice] = useState<ComparisonWinner | null>(null);
  const [mediaA, setMediaA] = useState<SetbackMedia | null>(null);
  const [mediaB, setMediaB] = useState<SetbackMedia | null>(null);
  const [lineEditable, setLineEditable] = useState(false);

  useEffect(() => {
    saveSession3D(session);
  }, [session]);

  useEffect(() => {
    let active = true;
    if (!session) {
      setMediaA(null);
      setMediaB(null);
      return;
    }

    Promise.all([
      loadSetbackMedia(session.pointA.id),
      loadSetbackMedia(session.pointB.id),
    ]).then(([a, b]) => {
      if (!active) return;
      setMediaA(a);
      setMediaB(b);
    });

    return () => {
      active = false;
    };
  }, [session?.pointA.id, session?.pointB.id]);

  const handleStart = (
    bounds: SaddleBounds3D,
    locked: AxisLock3D,
    startPoint?: Partial<SaddlePoint3D>,
  ) => {
    setSession(createSaddle3DSession(bounds, locked, startPoint));
    setChoice(null);
  };

  const handleSaveMedia = async (slot: 'A' | 'B', media: SetbackMedia) => {
    if (slot === 'A') setMediaA(media);
    else setMediaB(media);
    await saveSetbackMedia(media);
  };

  const handleChangeRefLine = (y: number) => {
    setSession((prev) => (prev ? { ...prev, referenceLineY: y } : prev));
  };

  const handleSubmit = () => {
    if (!session || !choice) return;
    setSession(advanceSaddle3D(session, choice));
    setChoice(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleUndo = () => {
    setSession((prev) => (prev ? undoSaddle3D(prev) : prev));
    setChoice(null);
  };

  const handleToggleLock = (axis: keyof AxisLock3D) => {
    setSession((prev) =>
      prev
        ? { ...prev, locked: { ...prev.locked, [axis]: !prev.locked[axis] } }
        : prev,
    );
  };

  const handleFinishEarly = () => {
    setSession((prev) => (prev ? { ...prev, finishedEarly: true } : prev));
  };

  const handleContinue = () => {
    setSession((prev) => (prev ? { ...prev, finishedEarly: false } : prev));
  };

  const handleReset = async () => {
    setSession(null);
    setChoice(null);
    setMediaA(null);
    setMediaB(null);
    await clearAllMedia();
  };

  const labelA = session ? formatSaddle3D(session.pointA.coords, session.locked) : '';
  const labelB = session ? formatSaddle3D(session.pointB.coords, session.locked) : '';
  const deltaB = session
    ? formatSaddleDelta(session.pointA.coords, session.pointB.coords, session.locked)
    : null;

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="brand">
          <h1>Saddle Fit</h1>
          <span className="brand-sub">A vs. B Bayesian Search</span>
        </div>
        <div className="top-actions">
          {session && (
            <button
              type="button"
              className="icon-btn"
              onClick={handleReset}
              aria-label="Reset session"
              title="New session"
            >
              <RotateCcw size={18} />
            </button>
          )}
        </div>
      </header>

      <main className="main-content">
        {!session ? (
          <SetupView onStart={handleStart} />
        ) : session.finishedEarly ? (
          <Summary3DView
            session={session}
            onReset={handleReset}
            onContinue={handleContinue}
          />
        ) : (
          <>
            <Saddle3DPanel
              session={session}
              onToggleLock={handleToggleLock}
              onUndo={handleUndo}
            />

            <MediaEditor
              metricLabel="Saddle"
              slotLabel="A"
              setbackMm={labelA}
              pointId={session.pointA.id}
              reused={session.pointA.reused}
              media={mediaA}
              referenceLineY={session.referenceLineY}
              lineEditable={lineEditable}
              onChangeReferenceLineY={handleChangeRefLine}
              onSaveMedia={(m) => handleSaveMedia('A', m)}
            />

            <MediaEditor
              metricLabel="Saddle"
              slotLabel="B"
              setbackMm={labelB}
              deltaText={deltaB}
              pointId={session.pointB.id}
              reused={session.pointB.reused}
              media={mediaB}
              referenceLineY={session.referenceLineY}
              lineEditable={lineEditable}
              onChangeReferenceLineY={handleChangeRefLine}
              onSaveMedia={(m) => handleSaveMedia('B', m)}
            />

            <SideBySideCompare
              labelA={labelA}
              labelB={labelB}
              mediaA={mediaA}
              mediaB={mediaB}
              referenceLineY={session.referenceLineY}
              lineEditable={lineEditable}
              onToggleLineEditable={() => setLineEditable((e) => !e)}
              onChangeReferenceLineY={handleChangeRefLine}
            />

            <OptometristPicker
              labelA={labelA}
              labelB={labelB}
              choice={choice}
              onChangeChoice={setChoice}
              onSubmitIteration={handleSubmit}
              onFinishEarly={handleFinishEarly}
            />
          </>
        )}
      </main>
    </div>
  );
};

export default App;
