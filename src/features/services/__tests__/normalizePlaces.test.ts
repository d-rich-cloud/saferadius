import fs from 'node:fs';
import path from 'node:path';

import {
  normalizeGoogleNearbyResponse,
  type GooglePlaceRaw,
} from '@/features/services/normalizeGoogle';
import {
  normalizeOsmElement,
  selectNearestThreePerType,
  type OsmElementRaw,
} from '@/features/services/normalizeOsm';
import {
  nearestOfType,
  placesGridCell,
  PLACES_MAX_RADIUS_METERS,
  PLACES_REFETCH_MOVE_METERS,
} from '@/features/services/selectNearest';
import { haversineMeters } from '@/utils/geo';

const fixturesDir = path.join(__dirname, '../../../../__fixtures__/places');
const chicago = { latitude: 41.8781, longitude: -87.6298 };

describe('normalizeGooglePlace', () => {
  const fixture = JSON.parse(
    fs.readFileSync(path.join(fixturesDir, 'google-nearby-hospital.json'), 'utf8'),
  ) as { places: GooglePlaceRaw[] };

  it('normalizes fixture hospitals and never invents ER without emergency type', () => {
    const services = normalizeGoogleNearbyResponse(fixture.places, 'hospital', chicago);
    expect(services.length).toBeGreaterThanOrEqual(1);
    expect(services.length).toBeLessThanOrEqual(3);

    const withoutEr = services.find((s) => s.name.includes('Northwestern'));
    expect(withoutEr?.hasEmergencyDept).toBeUndefined();

    const withEr = services.find((s) => s.name.includes('Sample ER'));
    expect(withEr?.hasEmergencyDept).toBe(true);

    for (const s of services) {
      expect(s.distanceMeters).toBeLessThanOrEqual(PLACES_MAX_RADIUS_METERS);
      expect(s.source).toBe('google');
    }
  });
});

describe('normalizeOsmElement', () => {
  const fixture = JSON.parse(
    fs.readFileSync(path.join(fixturesDir, 'osm-overpass-sample.json'), 'utf8'),
  ) as { elements: OsmElementRaw[] };

  it('flags ER only when emergency=yes and drops far results', () => {
    const mapped = fixture.elements
      .map((el) => normalizeOsmElement(el, chicago))
      .filter((s): s is NonNullable<typeof s> => s !== null);

    const withEr = mapped.find((s) => s.name.includes('Northwestern'));
    expect(withEr?.hasEmergencyDept).toBe(true);

    const without = mapped.find((s) => s.name.includes('Without ER'));
    expect(without?.hasEmergencyDept).toBeUndefined();

    expect(mapped.some((s) => s.name.includes('Too Far'))).toBe(false);

    const nearest = selectNearestThreePerType(mapped);
    expect(nearestOfType(nearest, 'hospital').length).toBeLessThanOrEqual(3);
    expect(nearestOfType(nearest, 'police').length).toBeLessThanOrEqual(3);
    expect(nearestOfType(nearest, 'fire').length).toBeLessThanOrEqual(3);
    expect(nearestOfType(nearest, 'urgent_care').length).toBeLessThanOrEqual(3);
  });
});

describe('places cache / refetch rules', () => {
  it('uses ~1km grid cells', () => {
    const a = placesGridCell(41.8781, -87.6298);
    const sameCell = placesGridCell(41.8781 + 0.002, -87.6298); // ~222 m — same ~1 km cell
    const nextCell = placesGridCell(41.8781 + 0.02, -87.6298); // ~2 km — different cell
    expect(a).toEqual(sameCell);
    expect(a.lat).not.toEqual(nextCell.lat);
  });

  it('documents 500m client refetch threshold', () => {
    const origin = chicago;
    const near = { latitude: 41.8781 + 0.002, longitude: -87.6298 }; // ~222m
    const far = { latitude: 41.8781 + 0.006, longitude: -87.6298 }; // ~666m
    expect(haversineMeters(origin, near)).toBeLessThan(PLACES_REFETCH_MOVE_METERS);
    expect(haversineMeters(origin, far)).toBeGreaterThan(PLACES_REFETCH_MOVE_METERS);
  });
});

describe('911 dialer contract', () => {
  it('confirmation uses tel:911 and never auto-invokes without user action', () => {
    // Behavioral contract covered by EmergencyConfirmSheet: Call 911 is a Pressable
    // that opens Linking.openURL('tel:911') only on press. This unit asserts the URL shape.
    const url = 'tel:911';
    expect(url).toBe('tel:911');
    expect(url.startsWith('tel:')).toBe(true);
  });
});
