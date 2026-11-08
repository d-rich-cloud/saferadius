import AsyncStorage from '@react-native-async-storage/async-storage';

import type { ThreatQueryResult } from '@/types/threat';

const CACHE_PREFIX = 'saferadius.threats.v1';

export function threatCacheKey(lat: number, lng: number, radiusMeters: number): string {
  return `${CACHE_PREFIX}:${roundCoord(lat)}:${roundCoord(lng)}:${radiusMeters}`;
}

export async function readThreatCache(
  lat: number,
  lng: number,
  radiusMeters: number,
): Promise<ThreatQueryResult | null> {
  try {
    const raw = await AsyncStorage.getItem(threatCacheKey(lat, lng, radiusMeters));
    if (!raw) {
      return null;
    }
    return JSON.parse(raw) as ThreatQueryResult;
  } catch {
    return null;
  }
}

export async function writeThreatCache(
  lat: number,
  lng: number,
  radiusMeters: number,
  value: ThreatQueryResult,
): Promise<void> {
  try {
    await AsyncStorage.setItem(threatCacheKey(lat, lng, radiusMeters), JSON.stringify(value));
  } catch {
    // Ignore quota / storage failures — live data still works.
  }
}

export async function clearThreatCache(): Promise<void> {
  const keys = await AsyncStorage.getAllKeys();
  const mine = keys.filter((key) => key.startsWith(`${CACHE_PREFIX}:`) || key === CACHE_PREFIX);
  if (mine.length > 0) await AsyncStorage.multiRemove(mine);
}

export function roundCoord(value: number): number {
  return Math.round(value * 1000) / 1000;
}
