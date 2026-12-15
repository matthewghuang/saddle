import React, { useEffect, useRef, useState } from 'react';
import { Lock, Pause, Play, Unlock } from 'lucide-react';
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
  const [mode, setMode] = useState<'screengrab' | 'clip'>('screengrab');
  const [playing, setPlaying] = useState(false);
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

  return (
    <section className="card compare-card">
      <div className="compare-header">
        <div>
          <h3>Side-by-Side Back Angle</h3>
          <p className="muted-sm">Shared fixed horizontal line across both views.</p>
        </div>
        <button
          type="button"
          className={`btn btn-sm ${lineEditable ? 'btn-primary' : 'btn-secondary'}`}
          onClick={onToggleLineEditable}
        >
          {lineEditable ? <Unlock size={14} /> : <Lock size={14} />}
          {lineEditable ? 'Lock Line' : 'Move Line'}
        </button>
      </div>

      <div className="compare-tabs">
        <button
          type="button"
          className={`tab-btn ${mode === 'screengrab' ? 'active' : ''}`}
          onClick={() => {
            setMode('screengrab');
            setPlaying(false);
          }}
        >
          Screengrabs
        </button>
        <button
          type="button"
          className={`tab-btn ${mode === 'clip' ? 'active' : ''}`}
          onClick={() => setMode('clip')}
        >
          Trimmed Clips
        </button>
      </div>

      <div className="compare-grid">
        <div className="compare-pane">
          <div className="compare-pane-label">A · {labelA}</div>
          <div className="compare-media-box">
            {mode === 'screengrab' ? (
              mediaA?.screenshotDataUrl ? (
                <img src={mediaA.screenshotDataUrl} alt={`Setback A (${labelA})`} />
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
              mediaB?.screenshotDataUrl ? (
                <img src={mediaB.screenshotDataUrl} alt={`Setback B (${labelB})`} />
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

      {mode === 'clip' && (urlA || urlB) && (
        <div className="compare-play-row">
          <button type="button" className="btn btn-secondary btn-sm" onClick={togglePlayBoth}>
            {playing ? <Pause size={15} /> : <Play size={15} />}
            {playing ? 'Pause Both' : 'Play Both Trims'}
          </button>
        </div>
      )}
    </section>
  );
};
