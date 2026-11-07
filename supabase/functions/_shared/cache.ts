import { roundCoord } from './geo.ts';
import type { ProviderResult } from './types.ts';

type CacheEntry = {
  expiresAt: number;
  value: ProviderResult;
};

const memory = new Map<string, CacheEntry>();

export const TTL_MS = {
  dataminr: 60_000,
  citizen: 60_000,
  crimeometer: 15 * 60_000,
  spotcrime: 60_000,
} as const;

export function cacheKey(provider: string, lat: number, lng: number, radiusMeters: number): string {
  return `${provider}:${roundCoord(lat)}:${roundCoord(lng)}:${radiusMeters}`;
}

export function cacheGet(key: string): ProviderResult | null {
  const hit = memory.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    memory.delete(key);
    return null;
  }
  return hit.value;
}

export function cacheSet(key: string, value: ProviderResult, ttlMs: number): void {
  memory.set(key, { value, expiresAt: Date.now() + ttlMs });
}

/** Test helper */
export function cacheClear(): void {
  memory.clear();
}
