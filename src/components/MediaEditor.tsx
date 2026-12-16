import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Pause,
  Play,
  Scissors,
  Sparkles,
  Upload,
} from 'lucide-react';
import { analyzeVideoPose } from '../domain/poseAnalysis';
import type { SetbackMedia } from '../storage/mediaStore';
import { ReferenceLineOverlay } from './ReferenceLineOverlay';
import { VideoCaptureModal } from './VideoCaptureModal';

interface MediaEditorProps {
  metricLabel?: string;
  slotLabel: 'A' | 'B';
  setbackMm: string;
  deltaText?: string | null;
  pointId: string;
  reused: boolean;
  media: SetbackMedia | null;
  referenceLineY: number;
  lineEditable: boolean;
  onChangeReferenceLineY: (y: number) => void;
  onSaveMedia: (media: SetbackMedia) => void;
}

const SPEEDS = [1, 0.5, 0.25] as const;

export const MediaEditor: React.FC<MediaEditorProps> = ({
  metricLabel = 'Setback',
  slotLabel,
  setbackMm,
  deltaText,
  pointId,
  reused,
  media,
  referenceLineY,
  lineEditable,
  onChangeReferenceLineY,
  onSaveMedia,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [showCamera, setShowCamera] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzePct, setAnalyzePct] = useState(0);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  useEffect(() => {
    if (!media?.videoBlob) {
      setVideoUrl(null);
      return;
    }
    const url = URL.createObjectURL(media.videoBlob);
    setVideoUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [media?.videoBlob]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, videoUrl]);

  const handleVideoFile = (blob: Blob, mimeType: string) => {
    const next: SetbackMedia = {
      pointId,
      videoBlob: blob,
      mimeType,
      trimStart: 0,
      trimEnd: 0,
      duration: 0,
      screenshotDataUrl: null,
      poseAnalysis: null,
      updatedAt: Date.now(),
    };
    onSaveMedia(next);
    setShowCamera(false);
    setPlaying(false);
    setAnalyzeError(null);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    handleVideoFile(file, file.type || 'video/mp4');
    e.target.value = '';
  };

  const handleLoadedMetadata = () => {
    const video = videoRef.current;
    if (!video || !media) return;
    video.playbackRate = playbackRate;
    const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    if (dur > 0 && (media.duration === 0 || media.trimEnd === 0)) {
      onSaveMedia({
        ...media,
        duration: dur,
        trimStart: 0,
        trimEnd: dur,
        updatedAt: Date.now(),
      });
    }
  };

  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video || !media || analyzing) return;
    const t = video.currentTime;
    setCurrentTime(t);
    const end = media.trimEnd > 0 ? media.trimEnd : media.duration;
    if (end > 0 && t >= end) {
      video.currentTime = media.trimStart;
      if (playing) {
        video.play().catch(() => {});
      }
    }
  };

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video || !media) return;
    if (video.paused) {
      const end = media.trimEnd > 0 ? media.trimEnd : media.duration;
      if (video.currentTime < media.trimStart || (end > 0 && video.currentTime >= end)) {
        video.currentTime = media.trimStart;
      }
      video.playbackRate = playbackRate;
      video.play().then(() => setPlaying(true)).catch(() => {});
    } else {
      video.pause();
      setPlaying(false);
    }
  };

  const stepFrame = (delta: number) => {
    const video = videoRef.current;
    if (!video || !media) return;
    video.pause();
    setPlaying(false);
    const maxDur = media.duration || video.duration || 0;
    const next = Math.max(0, Math.min(maxDur, video.currentTime + delta));
    video.currentTime = next;
    setCurrentTime(next);
  };

  const cycleSpeed = () => {
    const idx = SPEEDS.indexOf(playbackRate as (typeof SPEEDS)[number]);
    setPlaybackRate(SPEEDS[(idx + 1) % SPEEDS.length]);
  };

  const updateTrim = (field: 'trimStart' | 'trimEnd', value: number) => {
    if (!media) return;
    const maxDur = media.duration || 10;
    let trimStart = media.trimStart;
    let trimEnd = media.trimEnd || maxDur;

    if (field === 'trimStart') {
      trimStart = Math.min(value, Math.max(0, trimEnd - 0.2));
      if (videoRef.current) videoRef.current.currentTime = trimStart;
    } else {
      trimEnd = Math.max(value, Math.min(maxDur, trimStart + 0.2));
      if (videoRef.current) videoRef.current.currentTime = trimEnd;
    }

    onSaveMedia({
      ...media,
      trimStart,
      trimEnd,
      updatedAt: Date.now(),
    });
  };

  const captureScreengrab = () => {
    const video = videoRef.current;
    if (!video || !media) return;
    const width = video.videoWidth || 640;
    const height = video.videoHeight || 360;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    onSaveMedia({
      ...media,
      screenshotDataUrl: dataUrl,
      updatedAt: Date.now(),
    });
  };

  const handleAnalyzePose = async () => {
    const video = videoRef.current;
    if (!video || !media) return;
    setAnalyzing(true);
    setAnalyzePct(0);
    setAnalyzeError(null);
    try {
      const result = await analyzeVideoPose(
        video,
        media.trimStart,
        media.trimEnd,
        setAnalyzePct,
      );
      onSaveMedia({
        ...media,
        screenshotDataUrl: result.skeletonDataUrl,
        poseAnalysis: result,
        updatedAt: Date.now(),
      });
      setCurrentTime(result.bdcTime);
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : 'Pose analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const duration = media?.duration || 0;
  const trimStart = media?.trimStart ?? 0;
  const trimEnd = media?.trimEnd && media.trimEnd > 0 ? media.trimEnd : duration;
  const pose = media?.poseAnalysis;

  return (
    <section className={`card setback-card slot-${slotLabel.toLowerCase()}`}>
      <div className="setback-card-header">
        <div className="setback-title">
          <span className={`slot-badge slot-${slotLabel.toLowerCase()}`}>
            {metricLabel} {slotLabel}
          </span>
          <strong className="setback-value">{setbackMm}</strong>
        </div>
        <span className={`status-pill ${reused ? 'pill-reused' : 'pill-new'}`}>
          {reused ? 'Reused (no tool change)' : 'Adjust saddle'}
        </span>
      </div>

      {deltaText && !reused && (
        <div className="delta-banner" aria-label={`Adjustment delta for ${metricLabel} ${slotLabel}`}>
          <span className="muted-xs">Change:</span> <strong>{deltaText}</strong>
        </div>
      )}

      <div className="media-actions">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setShowCamera(true)}
        >
          <Camera size={15} /> Record
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload size={15} /> Upload
        </button>
        {videoUrl && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={analyzing || duration <= 0}
            onClick={handleAnalyzePose}
          >
            <Sparkles size={15} />
            {analyzing ? `Analyzing ${analyzePct}%` : 'AI Pose'}
          </button>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept="video/*"
          onChange={handleFileUpload}
          hidden
          aria-label={`Upload video for ${metricLabel} ${slotLabel}`}
        />
      </div>

      {analyzeError && <p className="error-text" role="alert">{analyzeError}</p>}

      {pose && (
        <div className="pose-stats-row" aria-label={`Pose kinematics for ${metricLabel} ${slotLabel}`}>
          <div className="pose-stat">
            <span className="muted-xs">Knee (BDC)</span>
            <strong>{pose.maxKneeAngle}°</strong>
          </div>
          <div className="pose-stat">
            <span className="muted-xs">Hip (TDC)</span>
            <strong>{pose.minHipAngle}°</strong>
          </div>
          <div className="pose-stat">
            <span className="muted-xs">Back Angle</span>
            <strong>{pose.avgBackAngle}°</strong>
          </div>
        </div>
      )}

      {videoUrl ? (
        <div className="video-editor">
          <div className="video-frame">
            <video
              ref={videoRef}
              src={videoUrl}
              playsInline
              muted
              onLoadedMetadata={handleLoadedMetadata}
              onTimeUpdate={handleTimeUpdate}
              onPause={() => setPlaying(false)}
              onPlay={() => setPlaying(true)}
              className="video-el"
            />
            <ReferenceLineOverlay
              y={referenceLineY}
              editable={lineEditable}
              onChangeY={onChangeReferenceLineY}
            />
          </div>

          {duration > 0 && (
            <input
              type="range"
              className="scrub-bar"
              min={0}
              max={duration}
              step={0.05}
              value={Math.min(currentTime, duration)}
              onChange={(e) => {
                const t = Number(e.target.value);
                setCurrentTime(t);
                if (videoRef.current) videoRef.current.currentTime = t;
              }}
              aria-label={`Scrub ${metricLabel} ${slotLabel} video`}
            />
          )}

          <div className="video-toolbar">
            <div className="playback-controls">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => stepFrame(-0.05)}
                aria-label="Step back 0.05s"
              >
                <ChevronLeft size={15} />
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={togglePlay}>
                {playing ? <Pause size={15} /> : <Play size={15} />}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => stepFrame(0.05)}
                aria-label="Step forward 0.05s"
              >
                <ChevronRight size={15} />
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={cycleSpeed}
                aria-label="Playback speed"
              >
                {playbackRate}x
              </button>
            </div>
            <span className="time-readout">
              {currentTime.toFixed(1)}s / {duration.toFixed(1)}s
            </span>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={captureScreengrab}
            >
              <ImageIcon size={15} /> Grab
            </button>
          </div>

          {duration > 0 && (
            <div className="trim-controls">
              <div className="trim-header">
                <Scissors size={14} />
                <span>
                  Clip Trim: {trimStart.toFixed(1)}s – {trimEnd.toFixed(1)}s (
                  {(trimEnd - trimStart).toFixed(1)}s)
                </span>
              </div>
              <div className="trim-sliders">
                <label className="trim-field">
                  <span>Start</span>
                  <input
                    type="range"
                    min={0}
                    max={duration}
                    step={0.1}
                    value={trimStart}
                    onChange={(e) => updateTrim('trimStart', Number(e.target.value))}
                    aria-label={`${metricLabel} ${slotLabel} trim start`}
                  />
                </label>
                <label className="trim-field">
                  <span>End</span>
                  <input
                    type="range"
                    min={0}
                    max={duration}
                    step={0.1}
                    value={trimEnd}
                    onChange={(e) => updateTrim('trimEnd', Number(e.target.value))}
                    aria-label={`${metricLabel} ${slotLabel} trim end`}
                  />
                </label>
              </div>
            </div>
          )}

          {media?.screenshotDataUrl && (
            <div className="grab-preview">
              <span className="muted-sm">
                {pose ? 'Auto-BDC Skeleton Screengrab' : 'Saved Screengrab'}
              </span>
              <div className="grab-thumb-wrap">
                <img
                  src={media.screenshotDataUrl}
                  alt={`${metricLabel} ${slotLabel} screengrab`}
                  className="grab-thumb"
                />
                <ReferenceLineOverlay y={referenceLineY} showLabel={false} />
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="empty-media">
          Record or upload a pedaling clip for {setbackMm} (optional).
        </div>
      )}

      {showCamera && (
        <VideoCaptureModal
          label={`${metricLabel} ${slotLabel} (${setbackMm})`}
          referenceLineY={referenceLineY}
          onCaptured={handleVideoFile}
          onClose={() => setShowCamera(false)}
        />
      )}
    </section>
  );
};
