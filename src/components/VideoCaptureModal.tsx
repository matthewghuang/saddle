import React, { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, Square, X } from 'lucide-react';
import { ReferenceLineOverlay } from './ReferenceLineOverlay';

interface VideoCaptureModalProps {
  label: string;
  referenceLineY: number;
  onCaptured: (blob: Blob, mimeType: string) => void;
  onClose: () => void;
}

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
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);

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
          video: { facingMode },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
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

  useEffect(() => {
    if (!recording) return;
    const id = window.setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => window.clearInterval(id);
  }, [recording]);

  const startRecording = () => {
    if (!streamRef.current) return;
    chunksRef.current = [];
    const preferredTypes = [
      'video/mp4',
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
    ];
    const mimeType =
      preferredTypes.find((t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)) ??
      '';

    try {
      const recorder = mimeType
        ? new MediaRecorder(streamRef.current, { mimeType })
        : new MediaRecorder(streamRef.current);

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
  };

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
              {recording && (
                <div className="rec-pill">
                  <span className="rec-dot" /> REC 0:{String(elapsed).padStart(2, '0')}
                </div>
              )}
            </>
          )}
        </div>

        <div className="camera-controls">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={recording}
            onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
          >
            <RefreshCw size={16} /> Flip
          </button>

          {!recording ? (
            <button
              type="button"
              className="btn btn-danger"
              disabled={!!error}
              onClick={startRecording}
            >
              <Camera size={18} /> Start Recording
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
