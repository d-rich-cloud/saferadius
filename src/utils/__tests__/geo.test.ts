import { boundingBox, haversineMeters, isWithinRadius } from '@/utils/geo';

describe('haversineMeters', () => {
  it('returns ~0 for identical points', () => {
    const p = { latitude: 41.8781, longitude: -87.6298 };
    expect(haversineMeters(p, p)).toBeLessThan(0.01);
  });

  it('matches a known Chicago–NYC approximate distance', () => {
    const chicago = { latitude: 41.8781, longitude: -87.6298 };
    const nyc = { latitude: 40.7128, longitude: -74.006 };
    const meters = haversineMeters(chicago, nyc);
    // ~1,145 km
    expect(meters).toBeGreaterThan(1_100_000);
    expect(meters).toBeLessThan(1_200_000);
  });

  it('treats 239 m as inside a 240 m radius and 241 m as outside', () => {
    const origin = { latitude: 41.8781, longitude: -87.6298 };
    // Move due north by exact meter offsets using 111_320 m/deg latitude.
    const at239 = {
      latitude: origin.latitude + 239 / 111_320,
      longitude: origin.longitude,
    };
    const at241 = {
      latitude: origin.latitude + 241 / 111_320,
      longitude: origin.longitude,
    };

    expect(haversineMeters(origin, at239)).toBeLessThanOrEqual(240);
    expect(isWithinRadius(origin, at239, 240)).toBe(true);

    expect(haversineMeters(origin, at241)).toBeGreaterThan(240);
    expect(isWithinRadius(origin, at241, 240)).toBe(false);
  });
});

describe('boundingBox', () => {
  it('contains the origin and expands with radius', () => {
    const box = boundingBox(34.05, -118.25, 1000);
    expect(box.minLat).toBeLessThan(34.05);
    expect(box.maxLat).toBeGreaterThan(34.05);
    expect(box.minLng).toBeLessThan(-118.25);
    expect(box.maxLng).toBeGreaterThan(-118.25);
  });
});
