import { haversineMeters } from '../geo.ts';
import { logInfo, logWarn } from '../log.ts';
import type { NormalizedPlace, PlacesType } from './placesGoogle.ts';

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const MAX_RADIUS_METERS = 16_000;
const USER_AGENT = 'SafeRadius/1.0 (internal field safety app; contact: ops@saferadius.local)';

/**
 * Compact Overpass query for hospital / police / fire / urgent care within radius.
 * Respects Overpass usage: identify User-Agent, keep query small, cache upstream.
 */
export function buildOverpassQuery(lat: number, lng: number, radiusMeters: number): string {
  const r = Math.min(Math.round(radiusMeters), MAX_RADIUS_METERS);
  return `
[out:json][timeout:25];
(
  node["amenity"="hospital"](around:${r},${lat},${lng});
  way["amenity"="hospital"](around:${r},${lat},${lng});
  node["amenity"="police"](around:${r},${lat},${lng});
  way["amenity"="police"](around:${r},${lat},${lng});
  node["amenity"="fire_station"](around:${r},${lat},${lng});
  way["amenity"="fire_station"](around:${r},${lat},${lng});
  node["amenity"="clinic"]["healthcare"="clinic"](around:${r},${lat},${lng});
  way["amenity"="clinic"]["healthcare"="clinic"](around:${r},${lat},${lng});
  node["healthcare"="urgent_care"](around:${r},${lat},${lng});
  way["healthcare"="urgent_care"](around:${r},${lat},${lng});
);
out center tags 40;
`.trim();
}

export async function fetchOsmPlaces(
  lat: number,
  lng: number,
): Promise<{ places: NormalizedPlace[]; error?: string }> {
  const query = buildOverpassQuery(lat, lng, MAX_RADIUS_METERS);
  try {
    const response = await fetch(OVERPASS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': USER_AGENT,
      },
      body: `data=${encodeURIComponent(query)}`,
    });

    if (!response.ok) {
      logWarn('osm_places_http', { status: response.status });
      return { places: [], error: `osm_http_${response.status}` };
    }

    const payload = (await response.json()) as OverpassResponse;
    const origin = { latitude: lat, longitude: lng };
    const mapped = (payload.elements ?? [])
      .map((el) => mapOsmElement(el, origin))
      .filter((p): p is NormalizedPlace => p !== null);

    const nearest = selectNearestThreePerType(mapped);
    logInfo('osm_places_ok', { count: nearest.length });
    return { places: nearest };
  } catch (error) {
    logWarn('osm_places_error', {
      message: error instanceof Error ? error.message : 'unknown',
    });
    return { places: [], error: 'osm_fetch_failed' };
  }
}

export function mapOsmElement(
  el: OverpassElement,
  origin: { latitude: number; longitude: number },
): NormalizedPlace | null {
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

  const phone = tags.phone ?? tags['contact:phone'];

  return {
    id: `osm:${el.type}:${el.id}`,
    type,
    name,
    latitude,
    longitude,
    address: formatOsmAddress(tags),
    phone,
    hasEmergencyDept,
    distanceMeters,
    source: 'osm',
  };
}

export function selectNearestThreePerType(places: NormalizedPlace[]): NormalizedPlace[] {
  const byType: Record<PlacesType, NormalizedPlace[]> = {
    hospital: [],
    police: [],
    fire: [],
    urgent_care: [],
  };
  for (const place of places) {
    byType[place.type].push(place);
  }
  const out: NormalizedPlace[] = [];
  for (const type of Object.keys(byType) as PlacesType[]) {
    out.push(...byType[type].sort((a, b) => a.distanceMeters - b.distanceMeters).slice(0, 3));
  }
  return out;
}

function osmTypeFromTags(tags: Record<string, string>): PlacesType | null {
  if (tags.amenity === 'hospital') return 'hospital';
  if (tags.amenity === 'police') return 'police';
  if (tags.amenity === 'fire_station') return 'fire';
  if (tags.healthcare === 'urgent_care') return 'urgent_care';
  if (tags.amenity === 'clinic' && tags.healthcare === 'clinic') {
    // Clinics are not ERs — surface as urgent care optional type when tagged as clinic.
    return 'urgent_care';
  }
  return null;
}

function defaultName(type: PlacesType): string {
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
  if (parts.length === 0) return undefined;
  return parts.join(' ');
}

type OverpassElement = {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

type OverpassResponse = {
  elements?: OverpassElement[];
};
