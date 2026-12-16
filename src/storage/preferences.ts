import type { Saddle3DSession } from '../domain/saddle3dSession';

const SESSION_3D_KEY = 'bisect-setback:session3d:v2';

export function loadSession3D(): Saddle3DSession | null {
  try {
    const raw = localStorage.getItem(SESSION_3D_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Saddle3DSession;
  } catch {
    return null;
  }
}

export function saveSession3D(session: Saddle3DSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(SESSION_3D_KEY);
    } else {
      localStorage.setItem(SESSION_3D_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore quota errors
  }
}
