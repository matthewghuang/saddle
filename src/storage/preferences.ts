import type { MeasureWeights, SearchSession } from '../domain/goldenSection';
import type { Saddle3DSession } from '../domain/saddle3dSession';

export interface UserPreferences {
  weights: MeasureWeights;
  defaultTolerance: number;
  decimals: number;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  weights: {
    muscleEngagement: 1,
    hipFunction: 1,
    backAngle: 1,
    stability: 1,
  },
  defaultTolerance: 2,
  decimals: 1,
};

const PREFS_KEY = 'bisect-setback:prefs:v1';
const SESSION_KEY = 'bisect-setback:session:v1';
const SESSION_3D_KEY = 'bisect-setback:session3d:v1';

export function loadPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      weights: {
        muscleEngagement: parsed.weights?.muscleEngagement ?? 1,
        hipFunction: parsed.weights?.hipFunction ?? 1,
        backAngle: parsed.weights?.backAngle ?? 1,
        stability: parsed.weights?.stability ?? 1,
      },
      defaultTolerance: parsed.defaultTolerance ?? 2,
      decimals: parsed.decimals ?? 1,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore quota errors
  }
}

export function loadSession(): SearchSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SearchSession;
  } catch {
    return null;
  }
}

export function saveSession(session: SearchSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(SESSION_KEY);
    } else {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore quota errors
  }
}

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
