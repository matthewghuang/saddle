import React, { useEffect, useState } from 'react';
import { RotateCcw, Sliders } from 'lucide-react';
import {
  advanceSearch,
  advanceSearchByWinner,
  createSearchSession,
  formatMm,
  undoLastIteration,
  type ConfidenceLevel,
  type FitMode,
  type MeasureScores,
  type SearchSession,
} from './domain/goldenSection';
import { formatSaddle3D, type AxisLock3D, type SaddleBounds3D } from './domain/pbo3d';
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
import {
  loadPreferences,
  loadSession,
  loadSession3D,
  savePreferences,
  saveSession,
  saveSession3D,
  type UserPreferences,
} from './storage/preferences';
import { BeliefChart } from './components/BeliefChart';
import {
  BetterWorseScorer,
  combineHeightChoices,
  type BinaryChoice,
} from './components/BetterWorseScorer';
import { MediaEditor } from './components/MediaEditor';
import { PreferencesModal } from './components/PreferencesModal';
import { RelativeScorer } from './components/RelativeScorer';
import { Saddle3DPanel } from './components/Saddle3DPanel';
import { SetupView } from './components/SetupView';
import { SideBySideCompare } from './components/SideBySideCompare';
import { Summary3DView } from './components/Summary3DView';
import { SummaryView } from './components/SummaryView';

const ZERO_SCORES: MeasureScores = {
  muscleEngagement: 0,
  hipFunction: 0,
  backAngle: 0,
  stability: 0,
};

export const App: React.FC = () => {
  const [preferences, setPreferences] = useState<UserPreferences>(() =>
    loadPreferences(),
  );
  const [session, setSession] = useState<SearchSession | null>(() => loadSession());
  const [session3D, setSession3D] = useState<Saddle3DSession | null>(() =>
    loadSession3D(),
  );
  const [scores, setScores] = useState<MeasureScores>(ZERO_SCORES);
  const [overallChoice, setOverallChoice] = useState<BinaryChoice | null>(null);
  const [cadenceChoice, setCadenceChoice] = useState<BinaryChoice | null>(null);
  const [confidence, setConfidence] = useState<ConfidenceLevel>('high');
  const [mediaA, setMediaA] = useState<SetbackMedia | null>(null);
  const [mediaB, setMediaB] = useState<SetbackMedia | null>(null);
  const [showPrefs, setShowPrefs] = useState(false);
  const [lineEditable, setLineEditable] = useState(false);

  useEffect(() => {
    savePreferences(preferences);
  }, [preferences]);

  useEffect(() => {
    saveSession(session);
  }, [session]);

  useEffect(() => {
    saveSession3D(session3D);
  }, [session3D]);

  const activePointAId = session3D?.pointA.id ?? session?.pointA.id ?? null;
  const activePointBId = session3D?.pointB.id ?? session?.pointB.id ?? null;

  useEffect(() => {
    let active = true;
    if (!activePointAId || !activePointBId) {
      setMediaA(null);
      setMediaB(null);
      return;
    }

    Promise.all([
      loadSetbackMedia(activePointAId),
      loadSetbackMedia(activePointBId),
    ]).then(([a, b]) => {
      if (!active) return;
      setMediaA(a);
      setMediaB(b);
    });

    return () => {
      active = false;
    };
  }, [activePointAId, activePointBId]);

  const resetInputs = () => {
    setScores(ZERO_SCORES);
    setOverallChoice(null);
    setCadenceChoice(null);
    setConfidence('high');
  };

  const handleStart1D = (opts: {
    mode: FitMode;
    low: number;
    high: number;
    tolerance: number;
  }) => {
    setSession3D(null);
    setSession(createSearchSession(opts));
    resetInputs();
  };

  const handleStart3D = (bounds: SaddleBounds3D, locked: AxisLock3D) => {
    setSession(null);
    setSession3D(createSaddle3DSession(bounds, locked));
    resetInputs();
  };

  const handleSaveMedia = async (slot: 'A' | 'B', media: SetbackMedia) => {
    if (slot === 'A') setMediaA(media);
    else setMediaB(media);
    await saveSetbackMedia(media);
  };

  const handleChangeRefLine = (y: number) => {
    setSession((prev) => (prev ? { ...prev, referenceLineY: y } : prev));
    setSession3D((prev) => (prev ? { ...prev, referenceLineY: y } : prev));
  };

  const handleSubmitSetbackIteration = () => {
    if (!session) return;
    setSession(advanceSearch(session, scores, preferences.weights, confidence));
    resetInputs();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmitHeightIteration = () => {
    if (!session) return;
    const combined = combineHeightChoices(overallChoice, cadenceChoice);
    if (!combined) return;
    setSession(
      advanceSearchByWinner(
        session,
        combined.winner,
        undefined,
        confidence,
        combined.strength,
      ),
    );
    resetInputs();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit3DIteration = () => {
    if (!session3D) return;
    setSession3D(advanceSaddle3D(session3D, scores, preferences.weights, confidence));
    resetInputs();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleUndo = () => {
    if (session3D) {
      setSession3D((prev) => (prev ? undoSaddle3D(prev) : prev));
    } else if (session) {
      setSession((prev) => (prev ? undoLastIteration(prev) : prev));
    }
    resetInputs();
  };

  const handleToggleLock3D = (axis: keyof AxisLock3D) => {
    setSession3D((prev) =>
      prev
        ? { ...prev, locked: { ...prev.locked, [axis]: !prev.locked[axis] } }
        : prev,
    );
  };

  const handleFinishEarly = () => {
    setSession((prev) => (prev ? { ...prev, finishedEarly: true } : prev));
    setSession3D((prev) => (prev ? { ...prev, finishedEarly: true } : prev));
  };

  const handleContinue = () => {
    setSession((prev) => (prev ? { ...prev, finishedEarly: false } : prev));
    setSession3D((prev) => (prev ? { ...prev, finishedEarly: false } : prev));
  };

  const handleReset = async () => {
    setSession(null);
    setSession3D(null);
    resetInputs();
    setMediaA(null);
    setMediaB(null);
    await clearAllMedia();
  };

  const hasActiveSession = Boolean(session || session3D);
  const isHeightMode = session?.mode === 'height';
  const metricLabel = isHeightMode ? 'Height' : 'Setback';
  const headerTitle = session3D
    ? '3D Saddle Bisect'
    : isHeightMode
      ? 'Height Bisect'
      : 'Setback Bisect';

  const showSummary1D = Boolean(session && (session.converged || session.finishedEarly));

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="brand">
          <h1>{headerTitle}</h1>
          <span className="brand-sub">Preferential Bayesian Bike Fit</span>
        </div>
        <div className="top-actions">
          {hasActiveSession && (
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
          <button
            type="button"
            className="icon-btn"
            onClick={() => setShowPrefs(true)}
            aria-label="Open preferences"
            title="Weights & Preferences"
          >
            <Sliders size={18} />
          </button>
        </div>
      </header>

      <main className="main-content">
        {!hasActiveSession ? (
          <SetupView
            defaultTolerance={preferences.defaultTolerance}
            onStart1D={handleStart1D}
            onStart3D={handleStart3D}
          />
        ) : session3D ? (
          session3D.finishedEarly ? (
            <Summary3DView
              session={session3D}
              onReset={handleReset}
              onContinue={handleContinue}
            />
          ) : (
            <>
              <Saddle3DPanel
                session={session3D}
                onToggleLock={handleToggleLock3D}
                onUndo={handleUndo}
              />

              <MediaEditor
                metricLabel="Saddle"
                slotLabel="A"
                setbackMm={formatSaddle3D(session3D.pointA.coords)}
                pointId={session3D.pointA.id}
                reused={session3D.pointA.reused}
                media={mediaA}
                referenceLineY={session3D.referenceLineY}
                lineEditable={lineEditable}
                onChangeReferenceLineY={handleChangeRefLine}
                onSaveMedia={(m) => handleSaveMedia('A', m)}
              />

              <MediaEditor
                metricLabel="Saddle"
                slotLabel="B"
                setbackMm={formatSaddle3D(session3D.pointB.coords)}
                pointId={session3D.pointB.id}
                reused={session3D.pointB.reused}
                media={mediaB}
                referenceLineY={session3D.referenceLineY}
                lineEditable={lineEditable}
                onChangeReferenceLineY={handleChangeRefLine}
                onSaveMedia={(m) => handleSaveMedia('B', m)}
              />

              <SideBySideCompare
                labelA={formatSaddle3D(session3D.pointA.coords)}
                labelB={formatSaddle3D(session3D.pointB.coords)}
                mediaA={mediaA}
                mediaB={mediaB}
                referenceLineY={session3D.referenceLineY}
                lineEditable={lineEditable}
                onToggleLineEditable={() => setLineEditable((e) => !e)}
                onChangeReferenceLineY={handleChangeRefLine}
              />

              <RelativeScorer
                labelA={formatSaddle3D(session3D.pointA.coords)}
                labelB={formatSaddle3D(session3D.pointB.coords)}
                scores={scores}
                weights={preferences.weights}
                confidence={confidence}
                onChangeScores={setScores}
                onChangeConfidence={setConfidence}
                onSubmitIteration={handleSubmit3DIteration}
                onFinishEarly={handleFinishEarly}
              />
            </>
          )
        ) : showSummary1D && session ? (
          <SummaryView
            session={session}
            decimals={preferences.decimals}
            onReset={handleReset}
            onContinue={handleContinue}
          />
        ) : session ? (
          <>
            <BeliefChart
              session={session}
              decimals={preferences.decimals}
              onUndo={handleUndo}
            />

            <MediaEditor
              metricLabel={metricLabel}
              slotLabel="A"
              setbackMm={formatMm(session.pointA.value, preferences.decimals)}
              pointId={session.pointA.id}
              reused={session.pointA.reused}
              media={mediaA}
              referenceLineY={session.referenceLineY}
              lineEditable={lineEditable}
              onChangeReferenceLineY={handleChangeRefLine}
              onSaveMedia={(m) => handleSaveMedia('A', m)}
            />

            <MediaEditor
              metricLabel={metricLabel}
              slotLabel="B"
              setbackMm={formatMm(session.pointB.value, preferences.decimals)}
              pointId={session.pointB.id}
              reused={session.pointB.reused}
              media={mediaB}
              referenceLineY={session.referenceLineY}
              lineEditable={lineEditable}
              onChangeReferenceLineY={handleChangeRefLine}
              onSaveMedia={(m) => handleSaveMedia('B', m)}
            />

            <SideBySideCompare
              labelA={formatMm(session.pointA.value, preferences.decimals)}
              labelB={formatMm(session.pointB.value, preferences.decimals)}
              mediaA={mediaA}
              mediaB={mediaB}
              referenceLineY={session.referenceLineY}
              lineEditable={lineEditable}
              onToggleLineEditable={() => setLineEditable((e) => !e)}
              onChangeReferenceLineY={handleChangeRefLine}
            />

            {isHeightMode ? (
              <BetterWorseScorer
                metricLabel={metricLabel}
                labelA={formatMm(session.pointA.value, preferences.decimals)}
                labelB={formatMm(session.pointB.value, preferences.decimals)}
                overallChoice={overallChoice}
                cadenceChoice={cadenceChoice}
                confidence={confidence}
                onChangeOverall={setOverallChoice}
                onChangeCadence={setCadenceChoice}
                onChangeConfidence={setConfidence}
                onSubmitIteration={handleSubmitHeightIteration}
                onFinishEarly={handleFinishEarly}
              />
            ) : (
              <RelativeScorer
                labelA={formatMm(session.pointA.value, preferences.decimals)}
                labelB={formatMm(session.pointB.value, preferences.decimals)}
                scores={scores}
                weights={preferences.weights}
                confidence={confidence}
                onChangeScores={setScores}
                onChangeConfidence={setConfidence}
                onSubmitIteration={handleSubmitSetbackIteration}
                onFinishEarly={handleFinishEarly}
              />
            )}
          </>
        ) : null}
      </main>

      {showPrefs && (
        <PreferencesModal
          preferences={preferences}
          onChange={setPreferences}
          onClose={() => setShowPrefs(false)}
        />
      )}
    </div>
  );
};

export default App;
