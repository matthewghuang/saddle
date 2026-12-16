import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';

export interface Point2D {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

export interface RiderLandmarks {
  shoulder: Point2D;
  hip: Point2D;
  knee: Point2D;
  ankle: Point2D;
  side: 'left' | 'right';
}

export interface PoseAnalysisResult {
  maxKneeAngle: number; // degrees at BDC (e.g. 145)
  minHipAngle: number; // degrees at TDC (e.g. 50)
  avgBackAngle: number; // degrees vs horizontal (e.g. 42)
  bdcTime: number; // seconds
  framesAnalyzed: number;
  bdcLandmarks: RiderLandmarks;
  alignedDataUrl: string; // auto-cropped & scaled on hip/torso for no-tripod overlay
  skeletonDataUrl: string; // full BDC frame with skeleton drawn
}

/** Angle at vertex B formed by A-B-C in degrees (0..180). */
export function computeJointAngle(a: Point2D, b: Point2D, c: Point2D): number {
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const mag1 = Math.hypot(v1x, v1y);
  const mag2 = Math.hypot(v2x, v2y);
  if (mag1 < 1e-6 || mag2 < 1e-6) return 0;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (mag1 * mag2)));
  return (Math.acos(cos) * 180) / Math.PI;
}

/** Acute torso/back angle relative to horizontal in degrees (0..90). */
export function computeBackAngle(shoulder: Point2D, hip: Point2D): number {
  const dx = Math.abs(shoulder.x - hip.x);
  const dy = Math.abs(hip.y - shoulder.y);
  if (dx < 1e-6 && dy < 1e-6) return 0;
  return (Math.atan2(dy, dx) * 180) / Math.PI;
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

/**
 * Computes a normalized square crop box centered near the rider's hip/torso
 * scaled by torso length so A and B align even without a tripod.
 */
export function computeAlignedCropBox(
  lm: RiderLandmarks,
  videoW: number,
  videoH: number,
): { sx: number; sy: number; sw: number; sh: number } {
  const hipX = lm.hip.x * videoW;
  const hipY = lm.hip.y * videoH;
  const shX = lm.shoulder.x * videoW;
  const shY = lm.shoulder.y * videoH;

  const torsoLen = Math.max(40, Math.hypot(shX - hipX, shY - hipY));
  // Box spans ~3.2x torso length, centered slightly forward/down from hip to frame full rider
  const boxSize = torsoLen * 3.2;
  const centerX = (hipX + shX) / 2;
  const centerY = hipY + torsoLen * 0.15;

  return {
    sx: centerX - boxSize / 2,
    sy: centerY - boxSize / 2,
    sw: boxSize,
    sh: boxSize,
  };
}

let landmarkerPromise: Promise<PoseLandmarker> | null = null;

async function getLandmarker(): Promise<PoseLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm',
      );
      try {
        return await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
            delegate: 'GPU',
          },
          runningMode: 'IMAGE',
          numPoses: 1,
        });
      } catch {
        return await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
            delegate: 'CPU',
          },
          runningMode: 'IMAGE',
          numPoses: 1,
        });
      }
    })();
  }
  return landmarkerPromise;
}

function drawSkeleton(
  ctx: CanvasRenderingContext2D,
  lm: RiderLandmarks,
  w: number,
  h: number,
  offsetX = 0,
  offsetY = 0,
  scaleX = 1,
  scaleY = 1,
) {
  const pt = (p: Point2D) => ({
    x: (p.x * w - offsetX) * scaleX,
    y: (p.y * h - offsetY) * scaleY,
  });
  const s = pt(lm.shoulder);
  const hip = pt(lm.hip);
  const k = pt(lm.knee);
  const a = pt(lm.ankle);

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(s.x, s.y);
  ctx.lineTo(hip.x, hip.y);
  ctx.lineTo(k.x, k.y);
  ctx.lineTo(a.x, a.y);
  ctx.stroke();

  // Horizontal back-angle reference through hip
  ctx.strokeStyle = 'rgba(244, 63, 94, 0.85)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(hip.x - 90, hip.y);
  ctx.lineTo(hip.x + 90, hip.y);
  ctx.stroke();
  ctx.setLineDash([]);

  for (const p of [s, hip, k, a]) {
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
    ctx.fill();
  }
}

async function seekVideo(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve) => {
    const onSeeked = () => {
      video.removeEventListener('seeked', onSeeked);
      resolve();
    };
    video.addEventListener('seeked', onSeeked, { once: true });
    video.currentTime = time;
  });
}

/**
 * Analyzes a pedaling video clip on-device, computing BDC knee extension,
 * TDC hip angle, back angle, and an auto-aligned BDC frame for no-tripod overlay.
 */
export async function analyzeVideoPose(
  video: HTMLVideoElement,
  trimStart: number,
  trimEnd: number,
  onProgress?: (pct: number) => void,
): Promise<PoseAnalysisResult> {
  const landmarker = await getLandmarker();
  const dur = video.duration || 0;
  const start = Math.max(0, trimStart);
  const end = trimEnd > start ? Math.min(dur, trimEnd) : dur;
  const sampleCount = 24;

  const width = video.videoWidth || 640;
  const height = video.videoHeight || 360;
  const workCanvas = document.createElement('canvas');
  workCanvas.width = width;
  workCanvas.height = height;
  const workCtx = workCanvas.getContext('2d');
  if (!workCtx) throw new Error('Canvas 2D context unavailable.');

  const samples: Array<{
    time: number;
    lm: RiderLandmarks;
    kneeAngle: number;
    hipAngle: number;
    backAngle: number;
  }> = [];

  video.pause();

  for (let i = 0; i < sampleCount; i++) {
    const t = start + ((end - start) * i) / Math.max(1, sampleCount - 1);
    await seekVideo(video, t);
    workCtx.drawImage(video, 0, 0, width, height);

    const res = landmarker.detect(workCanvas);
    const pose = res.landmarks?.[0];
    if (pose && pose.length >= 29) {
      // MediaPipe indices: L(11,23,25,27), R(12,24,26,28)
      const leftVis =
        (pose[11].visibility ?? 0) +
        (pose[23].visibility ?? 0) +
        (pose[25].visibility ?? 0) +
        (pose[27].visibility ?? 0);
      const rightVis =
        (pose[12].visibility ?? 0) +
        (pose[24].visibility ?? 0) +
        (pose[26].visibility ?? 0) +
        (pose[28].visibility ?? 0);

      const useLeft = leftVis >= rightVis;
      const lm: RiderLandmarks = {
        shoulder: useLeft ? pose[11] : pose[12],
        hip: useLeft ? pose[23] : pose[24],
        knee: useLeft ? pose[25] : pose[26],
        ankle: useLeft ? pose[27] : pose[28],
        side: useLeft ? 'left' : 'right',
      };

      // Convert to pixel-aspect-corrected coords for accurate angles
      const aspect = width / height;
      const scale = (p: Point2D): Point2D => ({ x: p.x * aspect, y: p.y });
      const kneeAngle = computeJointAngle(scale(lm.hip), scale(lm.knee), scale(lm.ankle));
      const hipAngle = computeJointAngle(scale(lm.shoulder), scale(lm.hip), scale(lm.knee));
      const backAngle = computeBackAngle(scale(lm.shoulder), scale(lm.hip));

      samples.push({ time: t, lm, kneeAngle, hipAngle, backAngle });
    }
    onProgress?.(Math.round(((i + 1) / sampleCount) * 100));
  }

  if (samples.length < 3) {
    throw new Error('Could not detect rider pose. Ensure full side profile is visible.');
  }

  // BDC = highest ankle.y (lowest point in image); take top 20% of knee angles for robust max
  const sortedByAnkle = [...samples].sort((a, b) => b.lm.ankle.y - a.lm.ankle.y);
  const bdcSample = sortedByAnkle[0];
  const topCount = Math.max(2, Math.ceil(samples.length * 0.2));

  const maxKneeAngle = Math.round(
    median(
      [...samples]
        .sort((a, b) => b.kneeAngle - a.kneeAngle)
        .slice(0, topCount)
        .map((s) => s.kneeAngle),
    ),
  );
  const minHipAngle = Math.round(
    median(
      [...samples]
        .sort((a, b) => a.hipAngle - b.hipAngle)
        .slice(0, topCount)
        .map((s) => s.hipAngle),
    ),
  );
  const avgBackAngle = Math.round(median(samples.map((s) => s.backAngle)));

  // Seek to BDC frame to render both full skeleton screengrab and auto-aligned crop
  await seekVideo(video, bdcSample.time);
  workCtx.drawImage(video, 0, 0, width, height);

  // 1. Auto-aligned square crop (512x512) centered on hip/torso
  const crop = computeAlignedCropBox(bdcSample.lm, width, height);
  const alignedCanvas = document.createElement('canvas');
  alignedCanvas.width = 512;
  alignedCanvas.height = 512;
  const alignedCtx = alignedCanvas.getContext('2d')!;
  alignedCtx.fillStyle = '#000';
  alignedCtx.fillRect(0, 0, 512, 512);
  alignedCtx.drawImage(
    workCanvas,
    crop.sx,
    crop.sy,
    crop.sw,
    crop.sh,
    0,
    0,
    512,
    512,
  );
  drawSkeleton(
    alignedCtx,
    bdcSample.lm,
    width,
    height,
    crop.sx,
    crop.sy,
    512 / crop.sw,
    512 / crop.sh,
  );
  const alignedDataUrl = alignedCanvas.toDataURL('image/jpeg', 0.86);

  // 2. Full-frame BDC skeleton screengrab
  drawSkeleton(workCtx, bdcSample.lm, width, height);
  const skeletonDataUrl = workCanvas.toDataURL('image/jpeg', 0.85);

  return {
    maxKneeAngle,
    minHipAngle,
    avgBackAngle,
    bdcTime: bdcSample.time,
    framesAnalyzed: samples.length,
    bdcLandmarks: bdcSample.lm,
    alignedDataUrl,
    skeletonDataUrl,
  };
}
