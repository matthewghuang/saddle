import React, { useEffect, useRef, useState } from 'react';
import { Layers, Lock, Maximize2, Pause, Play, Sparkles, Unlock, X } from 'lucide-react';
import type { SetbackMedia } from '../storage/mediaStore';
import { ReferenceLineOverlay } from './ReferenceLineOverlay';

interface SideBySideCompareProps {
  labelA: string;
  labelB: string;
  mediaA: SetbackMedia | null;
  mediaB: SetbackMedia | null;
  referenceLineY: number;
  lineEditable: boolean;
  onToggleLineEditable: () => void;
  onChangeReferenceLineY: (y: number) => void;
}

type CompareMode = 'screengrab' | 'overlay' | 'clip';

function formatDegDiff(a: number, b: number): string {
  const d = b - a;
  const sign = d > 0 ? '+' : '';
  return `${a}° → ${b}° (${sign}${d}°)`;
}

export const SideBySideCompare: React.FC<SideBySideCompareProps> = ({
  labelA,
  labelB,
  mediaA,
  mediaB,
  referenceLineY,
  lineEditable,
  onToggleLineEditable,
  onChangeReferenceLineY,
}) => {
  const [mode, setMode] = useState<CompareMode>('screengrab');
  const [playing, setPlaying] = useState(false);
  const [overlayOpacity, setOverlayOpacity] = useState(0.5);
  const [flickerB, setFlickerB] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [urlA, setUrlA] = useState<string | null>(null);
  const [urlB, setUrlB] = useState<string | null>(null);
  const vidARef = useRef<HTMLVideoElement>(null);
  const vidBRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (!mediaA?.videoBlob) {
      setUrlA(null);
      return;
    }
    const url = URL.createObjectURL(mediaA.videoBlob);
    setUrlA(url);
    return () => URL.revokeObjectURL(url);
  }, [mediaA?.videoBlob]);

  useEffect(() => {
    if (!mediaB?.videoBlob) {
      setUrlB(null);
      return;
    }
    const url = URL.createObjectURL(mediaB.videoBlob);
    setUrlB(url);
    return () => URL.revokeObjectURL(url);
  }, [mediaB?.videoBlob]);

  const handleTimeLoop = (
    video: HTMLVideoElement | null,
    media: SetbackMedia | null,
  ) => {
    if (!video || !media) return;
    const end = media.trimEnd > 0 ? media.trimEnd : media.duration;
    if (end > 0 && video.currentTime >= end) {
      video.currentTime = media.trimStart;
      if (playing) video.play().catch(() => {});
    }
  };

  const togglePlayBoth = () => {
    const vids = [
      { el: vidARef.current, media: mediaA },
      { el: vidBRef.current, media: mediaB },
    ];
    if (playing) {
      vids.forEach(({ el }) => el?.pause());
      setPlaying(false);
    } else {
      vids.forEach(({ el, media }) => {
        if (!el || !media) return;
        el.currentTime = media.trimStart;
        el.play().catch(() => {});
      });
      setPlaying(true);
    }
  };

  const poseA = mediaA?.poseAnalysis;
  const poseB = mediaB?.poseAnalysis;
  const isAutoAligned = Boolean(poseA?.alignedDataUrl && poseB?.alignedDataUrl);
  const overlaySrcA = isAutoAligned ? poseA!.alignedDataUrl : mediaA?.screenshotDataUrl;
  const overlaySrcB = isAutoAligned ? poseB!.alignedDataUrl : mediaB?.screenshotDataUrl;
  const effectiveB = flickerB ? 1 : overlayOpacity;

  const content = (
    <>
      <div className="compare-header">
        <div>
          <h3>Compare A vs. B</h3>
          <p className="muted-sm">
            {isAutoAligned
              ? 'Auto-aligned on hip & torso (no tripod needed).'
              : 'Run AI Pose on A & B for auto-aligned overlay.'}
          </p>
        </div>
        <div className="compare-header-actions">
          <button
            type="button"
            className={`btn btn-sm ${lineEditable ? 'btn-primary' : 'btn-secondary'}`}
            onClick={onToggleLineEditable}
          >
            {lineEditable ? <Unlock size={14} /> : <Lock size={14} />}
            {lineEditable ? 'Lock' : 'Line'}
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setExpanded((e) => !e)}
            aria-label={expanded ? 'Close fullscreen compare' : 'Expand fullscreen compare'}
            title={expanded ? 'Close' : 'Fullscreen'}
          >
            {expanded ? <X size={18} /> : <Maximize2 size={16} />}
          </button>
        </div>
      </div>

      {poseA && poseB && (
        <div className="pose-diff-banner" aria-label="Kinematics comparison A to B">
          <div className="pose-diff-item">
            <span className="muted-xs">Knee (BDC)</span>
            <strong>{formatDegDiff(poseA.maxKneeAngle, poseB.maxKneeAngle)}</strong>
          </div>
          <div className="pose-diff-item">
            <span className="muted-xs">Hip (TDC)</span>
            <strong>{formatDegDiff(poseA.minHipAngle, poseB.minHipAngle)}</strong>
          </div>
          <div className="pose-diff-item">
            <span className="muted-xs">Back Angle</span>
            <strong>{formatDegDiff(poseA.avgBackAngle, poseB.avgBackAngle)}</strong>
          </div>
        </div>
      )}

      <div className="compare-tabs tabs-3">
        <button
          type="button"
          className={`tab-btn ${mode === 'screengrab' ? 'active' : ''}`}
          onClick={() => {
            setMode('screengrab');
            setPlaying(false);
          }}
        >
          Side-by-Side
        </button>
        <button
          type="button"
          className={`tab-btn ${mode === 'overlay' ? 'active' : ''}`}
          onClick={() => {
            setMode('overlay');
            setPlaying(false);
          }}
        >
          <Layers size={13} /> Overlay
        </button>
        <button
          type="button"
          className={`tab-btn ${mode === 'clip' ? 'active' : ''}`}
          onClick={() => setMode('clip')}
        >
          Clips
        </button>
      </div>

      {mode === 'overlay' ? (
        <div className="overlay-compare">
          {isAutoAligned && (
            <span className="status-pill pill-reused aligned-badge">
              <Sparkles size={12} /> Auto-aligned by Hip & Torso
            </span>
          )}
          <div className="compare-media-box overlay-box">
            {overlaySrcA ? (
              <img
                src={overlaySrcA}
                alt={`Saddle A (${labelA})`}
                className="overlay-img-base"
              />
            ) : (
              <div className="compare-placeholder">Grab or analyze A & B to overlay</div>
            )}
            {overlaySrcB && (
              <img
                src={overlaySrcB}
                alt={`Saddle B (${labelB})`}
                className="overlay-img-top"
                style={{ opacity: effectiveB }}
              />
            )}
            <ReferenceLineOverlay
              y={referenceLineY}
              editable={lineEditable}
              onChangeY={onChangeReferenceLineY}
              showLabel={false}
            />
          </div>

          <div className="overlay-controls">
            <div className="relative-slider-row">
              <span className="end-tag tag-a">A</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={overlayOpacity}
                onChange={(e) => setOverlayOpacity(Number(e.target.value))}
                aria-label="Overlay blend between A and B"
              />
              <span className="end-tag tag-b">B</span>
            </div>
            <button
              type="button"
              className={`btn btn-secondary btn-sm ${flickerB ? 'btn-primary' : ''}`}
              onPointerDown={() => setFlickerB(true)}
              onPointerUp={() => setFlickerB(false)}
              onPointerLeave={() => setFlickerB(false)}
              onPointerCancel={() => setFlickerB(false)}
            >
              Hold to Flicker B
            </button>
          </div>
        </div>
      ) : (
        <div className="compare-grid">
          <div className="compare-pane">
            <div className="compare-pane-label">A · {labelA}</div>
            <div className="compare-media-box">
              {mode === 'screengrab' ? (
                overlaySrcA ? (
                  <img src={overlaySrcA} alt={`Saddle A (${labelA})`} />
                ) : (
                  <div className="compare-placeholder">No screengrab</div>
                )
              ) : urlA ? (
                <video
                  ref={vidARef}
                  src={urlA}
                  playsInline
                  muted
                  onTimeUpdate={() => handleTimeLoop(vidARef.current, mediaA)}
                />
              ) : (
                <div className="compare-placeholder">No clip</div>
              )}
              <ReferenceLineOverlay
                y={referenceLineY}
                editable={lineEditable}
                onChangeY={onChangeReferenceLineY}
                showLabel={false}
              />
            </div>
          </div>

          <div className="compare-pane">
            <div className="compare-pane-label">B · {labelB}</div>
            <div className="compare-media-box">
              {mode === 'screengrab' ? (
                overlaySrcB ? (
                  <img src={overlaySrcB} alt={`Saddle B (${labelB})`} />
                ) : (
                  <div className="compare-placeholder">No screengrab</div>
                )
              ) : urlB ? (
                <video
                  ref={vidBRef}
                  src={urlB}
                  playsInline
                  muted
                  onTimeUpdate={() => handleTimeLoop(vidBRef.current, mediaB)}
                />
              ) : (
                <div className="compare-placeholder">No clip</div>
              )}
              <ReferenceLineOverlay
                y={referenceLineY}
                editable={lineEditable}
                onChangeY={onChangeReferenceLineY}
                showLabel={false}
              />
            </div>
          </div>
        </div>
      )}

      {mode === 'clip' && (urlA || urlB) && (
        <div className="compare-play-row">
          <button type="button" className="btn btn-secondary btn-sm" onClick={togglePlayBoth}>
            {playing ? <Pause size={15} /> : <Play size={15} />}
            {playing ? 'Pause Both' : 'Play Both Trims'}
          </button>
        </div>
      )}
    </>
  );

  if (expanded) {
    return (
      <div className="compare-fullscreen" role="dialog" aria-modal="true" aria-label="Fullscreen comparison">
        <div className="compare-fullscreen-inner">{content}</div>
      </div>
    );
  }

  return <section className="card compare-card">{content}</section>;
};
