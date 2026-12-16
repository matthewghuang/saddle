import React, { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, Square, Timer, X } from 'lucide-react';
import { ReferenceLineOverlay } from './ReferenceLineOverlay';

interface VideoCaptureModalProps {
  label: string;
  referenceLineY: number;
  onCaptured: (blob: Blob, mimeType: string) => void;
  onClose: () => void;
}

const DELAY_OPTIONS = [0, 5, 10] as const;
const AUTO_STOP_OPTIONS = [0, 10] as const;

export const VideoCaptureModal: React.FC<VideoCaptureModalProps> = ({
  label,
  referenceLineY,
  onCaptured,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [delaySec, setDelaySec] = useState<number>(5);
  const [autoStopSec, setAutoStopSec] = useState<number>(10);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [tiltDeg, setTiltDeg] = useState<number | null>(null);
  const [actualFps, setActualFps] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const handleOrient = (e: DeviceOrientationEvent) => {
      if (typeof e.gamma === 'number') {
        setTiltDeg(Math.round(e.gamma));
      }
    };
    window.addEventListener('deviceorientation', handleOrient);
    return () => window.removeEventListener('deviceorientation', handleOrient);
  }, []);
  useEffect(() => {
    let active = true;
    setError(null);

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Camera API is not supported in this browser. Use Upload Video instead.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode,
            frameRate: { ideal: 240 },
          },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack) {
          const caps = videoTrack.getCapabilities?.();
          const maxFps = caps?.frameRate?.max;
          if (typeof maxFps === 'number' && maxFps > 0) {
            await videoTrack
              .applyConstraints({ frameRate: { ideal: maxFps } })
              .catch(() => {});
          }
          const settings = videoTrack.getSettings?.();
          if (typeof settings?.frameRate === 'number' && settings.frameRate > 0) {
            setActualFps(Math.round(settings.frameRate));
          }
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch {
        if (active) {
          setError('Could not access camera. Check permissions or use Upload Video.');
        }
      }
    }

    startCamera();

    return () => {
      active = false;
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [facingMode]);

  const beginMediaRecorder = () => {
    if (!streamRef.current) return;
    chunksRef.current = [];
    const preferredTypes = [
      'video/mp4',
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
    ];
    const mimeType =
      preferredTypes.find(
        (t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t),
      ) ?? '';

    try {
      const options: MediaRecorderOptions = {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: 8_000_000,
      };
      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(streamRef.current, options);
      } catch {
        recorder = mimeType
          ? new MediaRecorder(streamRef.current, { mimeType })
          : new MediaRecorder(streamRef.current);
      }
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        const finalType = recorder.mimeType || mimeType || 'video/webm';
        const blob = new Blob(chunksRef.current, { type: finalType });
        onCaptured(blob, finalType);
      };

      recorderRef.current = recorder;
      recorder.start(250);
      setElapsed(0);
      setRecording(true);
    } catch {
      setError('Recording is not supported on this device. Use Upload Video instead.');
    }
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setRecording(false);
    setCountdown(null);
  };

  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      setCountdown(null);
      beginMediaRecorder();
      return;
    }
    const id = window.setTimeout(() => setCountdown((c) => (c !== null ? c - 1 : null)), 1000);
    return () => window.clearTimeout(id);
  }, [countdown]);

  useEffect(() => {
    if (!recording) return;
    const id = window.setInterval(() => {
      setElapsed((e) => {
        const next = e + 1;
        if (autoStopSec > 0 && next >= autoStopSec) {
          stopRecording();
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [recording, autoStopSec]);

  const handleRecordClick = () => {
    if (delaySec > 0) {
      setCountdown(delaySec);
    } else {
      beginMediaRecorder();
    }
  };

  const isBusy = recording || countdown !== null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={`Record video for ${label}`}>
      <div className="camera-sheet">
        <div className="modal-header">
          <div>
            <h3>Record {label}</h3>
            <p className="muted-sm">Keep the camera fixed in the same spot.</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close camera">
            <X size={20} />
          </button>
        </div>

        <div className="camera-stage">
          {error ? (
            <div className="camera-error">{error}</div>
          ) : (
            <>
              <video ref={videoRef} playsInline muted className="camera-preview" />
              <ReferenceLineOverlay y={referenceLineY} showLabel />
              <div className="camera-badges">
                {actualFps !== null && (
                  <div className="level-pill">{actualFps} fps</div>
                )}
                {tiltDeg !== null && (
                  <div className={`level-pill ${Math.abs(tiltDeg) <= 2 ? 'is-level' : ''}`}>
                    Level {tiltDeg > 0 ? '+' : ''}{tiltDeg}°
                  </div>
                )}
              </div>
              {countdown !== null && countdown > 0 && (
                <div className="countdown-overlay" aria-live="assertive">
                  <span>{countdown}</span>
                </div>
              )}
              {recording && (
                <div className="rec-pill">
                  <span className="rec-dot" /> REC 0:{String(elapsed).padStart(2, '0')}
                  {autoStopSec > 0 ? ` / 0:${String(autoStopSec).padStart(2, '0')}` : ''}
                </div>
              )}
            </>
          )}
        </div>

        <div className="camera-timer-row">
          <div className="timer-group">
            <Timer size={14} />
            <span className="muted-xs">Delay</span>
            {DELAY_OPTIONS.map((sec) => (
              <button
                key={sec}
                type="button"
                disabled={isBusy}
                className={`conf-pill ${delaySec === sec ? 'is-selected' : ''}`}
                onClick={() => setDelaySec(sec)}
              >
                {sec === 0 ? 'Off' : `${sec}s`}
              </button>
            ))}
          </div>
          <div className="timer-group">
            <span className="muted-xs">Auto-stop</span>
            {AUTO_STOP_OPTIONS.map((sec) => (
              <button
                key={sec}
                type="button"
                disabled={isBusy}
                className={`conf-pill ${autoStopSec === sec ? 'is-selected' : ''}`}
                onClick={() => setAutoStopSec(sec)}
              >
                {sec === 0 ? 'Off' : `${sec}s`}
              </button>
            ))}
          </div>
        </div>

        <div className="camera-controls">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={isBusy}
            onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
          >
            <RefreshCw size={16} /> Flip
          </button>

          {countdown !== null ? (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setCountdown(null)}
            >
              Cancel Timer
            </button>
          ) : !recording ? (
            <button
              type="button"
              className="btn btn-danger"
              disabled={!!error}
              onClick={handleRecordClick}
            >
              <Camera size={18} /> {delaySec > 0 ? `Record (${delaySec}s)` : 'Start Recording'}
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={stopRecording}>
              <Square size={16} /> Stop & Use
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
