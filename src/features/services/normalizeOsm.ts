import type { EmergencyService, EmergencyServiceType } from '@/types/services';
import { haversineMeters } from '@/utils/geo';

const MAX_RADIUS_METERS = 16_000;

export type OsmElementRaw = {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

export function normalizeOsmElement(
  el: OsmElementRaw,
  origin: { latitude: number; longitude: number },
): EmergencyService | null {
  const latitude = el.lat ?? el.center?.lat;
  const longitude = el.lon ?? el.center?.lon;
  if (typeof latitude !== 'number' || typeof longitude !== 'number') return null;

  const tags = el.tags ?? {};
  const type = osmTypeFromTags(tags);
  if (!type) return null;

  const name = (tags.name ?? tags['name:en'] ?? defaultName(type)).trim();
  const distanceMeters = haversineMeters(origin, { latitude, longitude });
  if (distanceMeters > MAX_RADIUS_METERS) return null;

  const hasEmergencyDept =
    type === 'hospital' && (tags.emergency === 'yes' || tags['emergency:ward'] === 'yes')
      ? true
      : undefined;

  return {
    id: `osm:${el.type}:${el.id}`,
    type,
    name,
    latitude,
    longitude,
    address: formatOsmAddress(tags),
    phone: tags.phone ?? tags['contact:phone'],
    hasEmergencyDept,
    distanceMeters,
    source: 'osm',
  };
}

export function selectNearestThreePerType(services: EmergencyService[]): EmergencyService[] {
  const buckets: Record<EmergencyServiceType, EmergencyService[]> = {
    hospital: [],
    police: [],
    fire: [],
    urgent_care: [],
  };
  for (const s of services) {
    buckets[s.type].push(s);
  }
  const out: EmergencyService[] = [];
  for (const type of Object.keys(buckets) as EmergencyServiceType[]) {
    out.push(...buckets[type].sort((a, b) => a.distanceMeters - b.distanceMeters).slice(0, 3));
  }
  return out;
}

function osmTypeFromTags(tags: Record<string, string>): EmergencyServiceType | null {
  if (tags.amenity === 'hospital') return 'hospital';
  if (tags.amenity === 'police') return 'police';
  if (tags.amenity === 'fire_station') return 'fire';
  if (tags.healthcare === 'urgent_care') return 'urgent_care';
  if (tags.amenity === 'clinic' && tags.healthcare === 'clinic') return 'urgent_care';
  return null;
}

function defaultName(type: EmergencyServiceType): string {
  switch (type) {
    case 'hospital':
      return 'Hospital';
    case 'police':
      return 'Police station';
    case 'fire':
      return 'Fire station';
    case 'urgent_care':
      return 'Urgent care';
  }
}

function formatOsmAddress(tags: Record<string, string>): string | undefined {
  const parts = [tags['addr:housenumber'], tags['addr:street'], tags['addr:city']].filter(Boolean);
  return parts.length ? parts.join(' ') : undefined;
}
