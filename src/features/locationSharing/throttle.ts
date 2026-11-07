export const LOCATION_MIN_INTERVAL_MS = 15_000;
export const LOCATION_MIN_MOVE_METERS = 25;
export const LOCATION_STALE_MS = 5 * 60_000;

export type ThrottleState = {
  lastSentAt: number | null;
  lastLat: number | null;
  lastLng: number | null;
};

export function shouldSendLocationUpdate(
  state: ThrottleState,
  next: { lat: number; lng: number; now?: number },
  distanceMeters: (
    a: { latitude: number; longitude: number },
    b: { latitude: number; longitude: number },
  ) => number,
): { send: boolean; reason?: string } {
  const now = next.now ?? Date.now();
  if (state.lastSentAt != null && now - state.lastSentAt < LOCATION_MIN_INTERVAL_MS) {
    return { send: false, reason: 'interval' };
  }
  if (state.lastLat != null && state.lastLng != null) {
    const moved = distanceMeters(
      { latitude: state.lastLat, longitude: state.lastLng },
      { latitude: next.lat, longitude: next.lng },
    );
    if (moved < LOCATION_MIN_MOVE_METERS) {
      return { send: false, reason: 'distance' };
    }
  }
  return { send: true };
}

export function isLocationStale(updatedAtIso: string, now = Date.now()): boolean {
  const t = Date.parse(updatedAtIso);
  if (Number.isNaN(t)) return true;
  return now - t > LOCATION_STALE_MS;
}

export type SharingDuration = '1h' | '4h' | 'until_off';

export function sharingUntilFromDuration(
  duration: SharingDuration,
  now = new Date(),
): string | null {
  if (duration === 'until_off') return null;
  const ms = duration === '1h' ? 60 * 60_000 : 4 * 60 * 60_000;
  return new Date(now.getTime() + ms).toISOString();
}
