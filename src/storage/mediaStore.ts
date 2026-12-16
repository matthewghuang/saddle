import type { PoseAnalysisResult } from '../domain/poseAnalysis';

export interface SetbackMedia {
  pointId: string;
  videoBlob: Blob | null;
  mimeType: string;
  trimStart: number;
  trimEnd: number;
  duration: number;
  screenshotDataUrl: string | null;
  poseAnalysis?: PoseAnalysisResult | null;
  updatedAt: number;
}

const DB_NAME = 'bisect-setback-media';
const STORE_NAME = 'media';
const DB_VERSION = 1;

const memoryFallback = new Map<string, SetbackMedia>();

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'pointId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

export async function saveSetbackMedia(media: SetbackMedia): Promise<void> {
  memoryFallback.set(media.pointId, media);
  const db = await openDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(media);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function loadSetbackMedia(
  pointId: string,
): Promise<SetbackMedia | null> {
  const db = await openDb();
  if (!db) {
    return memoryFallback.get(pointId) ?? null;
  }

  return new Promise<SetbackMedia | null>((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(pointId);
    req.onsuccess = () => {
      const result = (req.result as SetbackMedia | undefined) ?? null;
      if (result) {
        memoryFallback.set(pointId, result);
      }
      resolve(result ?? memoryFallback.get(pointId) ?? null);
    };
    req.onerror = () => resolve(memoryFallback.get(pointId) ?? null);
  });
}

export async function clearAllMedia(): Promise<void> {
  memoryFallback.clear();
  const db = await openDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}
