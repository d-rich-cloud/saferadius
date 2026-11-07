import { roundCoord } from './geo.ts';

/** ~1 km grid: 0.009° lat ≈ 1 km */
const GRID_STEP = 0.009;

type Entry = { expiresAt: number; value: unknown };

const memory = new Map<string, Entry>();

/** 24h — under Google's 30-day Places content cache ceiling. */
export const PLACES_TTL_MS = 24 * 60 * 60 * 1000;

export function placesGridKey(provider: string, lat: number, lng: number): string {
  const gLat = Math.round(lat / GRID_STEP) * GRID_STEP;
  const gLng = Math.round(lng / GRID_STEP) * GRID_STEP;
  return `places:${provider}:${roundCoord(gLat)}:${roundCoord(gLng)}`;
}

export function placesCacheGet<T>(key: string): T | null {
  const hit = memory.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    memory.delete(key);
    return null;
  }
  return hit.value as T;
}

export function placesCacheSet(key: string, value: unknown, ttlMs = PLACES_TTL_MS): void {
  memory.set(key, { value, expiresAt: Date.now() + ttlMs });
}

export function placesCacheClear(): void {
  memory.clear();
}
