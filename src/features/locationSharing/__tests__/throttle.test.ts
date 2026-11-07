import {
  isLocationStale,
  LOCATION_MIN_INTERVAL_MS,
  LOCATION_STALE_MS,
  sharingUntilFromDuration,
  shouldSendLocationUpdate,
} from '@/features/locationSharing/throttle';

const dist = (
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
) => {
  // rough meters for small deltas
  return Math.hypot(a.latitude - b.latitude, a.longitude - b.longitude) * 111_320;
};

describe('location throttle', () => {
  it('blocks updates inside interval', () => {
    const now = 1_000_000;
    const result = shouldSendLocationUpdate(
      { lastSentAt: now - 5_000, lastLat: 41.88, lastLng: -87.63 },
      { lat: 41.881, lng: -87.63, now },
      dist,
    );
    expect(result.send).toBe(false);
    expect(result.reason).toBe('interval');
    expect(LOCATION_MIN_INTERVAL_MS).toBe(15_000);
  });

  it('blocks small movements after interval', () => {
    const now = 1_000_000;
    const result = shouldSendLocationUpdate(
      { lastSentAt: now - 20_000, lastLat: 41.88, lastLng: -87.63 },
      { lat: 41.88005, lng: -87.63, now },
      dist,
    );
    expect(result.send).toBe(false);
    expect(result.reason).toBe('distance');
  });

  it('allows first update and after enough move', () => {
    const first = shouldSendLocationUpdate(
      { lastSentAt: null, lastLat: null, lastLng: null },
      { lat: 41.88, lng: -87.63, now: 1 },
      dist,
    );
    expect(first.send).toBe(true);

    const far = shouldSendLocationUpdate(
      { lastSentAt: 1, lastLat: 41.88, lastLng: -87.63 },
      { lat: 41.8805, lng: -87.63, now: 1 + 20_000 },
      dist,
    );
    expect(far.send).toBe(true);
  });

  it('marks stale after 5 minutes', () => {
    const now = Date.now();
    expect(isLocationStale(new Date(now - LOCATION_STALE_MS - 1).toISOString(), now)).toBe(true);
    expect(isLocationStale(new Date(now - 60_000).toISOString(), now)).toBe(false);
  });

  it('computes sharing_until durations', () => {
    const now = new Date('2026-11-07T12:00:00Z');
    expect(sharingUntilFromDuration('until_off', now)).toBeNull();
    expect(sharingUntilFromDuration('1h', now)).toBe('2026-11-07T13:00:00.000Z');
    expect(sharingUntilFromDuration('4h', now)).toBe('2026-11-07T16:00:00.000Z');
  });
});
