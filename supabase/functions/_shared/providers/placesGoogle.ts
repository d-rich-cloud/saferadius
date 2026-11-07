import { haversineMeters, roundCoord } from '../geo.ts';
import { logInfo, logWarn } from '../log.ts';

export type PlacesType = 'hospital' | 'police' | 'fire' | 'urgent_care';

export type NormalizedPlace = {
  id: string;
  type: PlacesType;
  name: string;
  latitude: number;
  longitude: number;
  address?: string;
  phone?: string;
  hasEmergencyDept?: boolean;
  openNow?: boolean;
  distanceMeters: number;
  source: 'google' | 'osm';
};

/** Verified against Places API (New) Nearby Search docs (2026-11). */
export const GOOGLE_NEARBY_URL = 'https://places.googleapis.com/v1/places:searchNearby';

/**
 * Field mask — only fields we use (controls SKU / cost).
 * See https://developers.google.com/maps/documentation/places/web-service/nearby-search
 */
export const GOOGLE_FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.location',
  'places.formattedAddress',
  'places.nationalPhoneNumber',
  'places.internationalPhoneNumber',
  'places.types',
  'places.primaryType',
  'places.currentOpeningHours.openNow',
].join(',');

const GOOGLE_TYPE_MAP: Record<PlacesType, string> = {
  hospital: 'hospital',
  police: 'police',
  fire: 'fire_station',
  urgent_care: 'urgent_care',
};

const MAX_RADIUS_METERS = 16_000; // ~10 miles
const PER_TYPE_LIMIT = 3;

export async function fetchGooglePlaces(
  lat: number,
  lng: number,
  apiKey: string,
): Promise<{ places: NormalizedPlace[]; error?: string }> {
  const origin = { latitude: lat, longitude: lng };
  const all: NormalizedPlace[] = [];

  for (const type of Object.keys(GOOGLE_TYPE_MAP) as PlacesType[]) {
    const includedType = GOOGLE_TYPE_MAP[type];
    try {
      const response = await fetch(GOOGLE_NEARBY_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': GOOGLE_FIELD_MASK,
        },
        body: JSON.stringify({
          includedTypes: [includedType],
          maxResultCount: PER_TYPE_LIMIT,
          rankPreference: 'DISTANCE',
          locationRestriction: {
            circle: {
              center: { latitude: lat, longitude: lng },
              radius: MAX_RADIUS_METERS,
            },
          },
        }),
      });

      if (!response.ok) {
        const text = await response.text();
        logWarn('google_places_http', { type, status: response.status, body: text.slice(0, 200) });
        return { places: [], error: `google_http_${response.status}` };
      }

      const payload = (await response.json()) as GoogleNearbyResponse;
      const mapped = (payload.places ?? [])
        .map((place) => mapGooglePlace(place, type, origin))
        .filter((p): p is NormalizedPlace => p !== null)
        .sort((a, b) => a.distanceMeters - b.distanceMeters)
        .slice(0, PER_TYPE_LIMIT);

      all.push(...mapped);
      logInfo('google_places_ok', { type, count: mapped.length });
    } catch (error) {
      logWarn('google_places_error', {
        type,
        message: error instanceof Error ? error.message : 'unknown',
      });
      return { places: [], error: 'google_fetch_failed' };
    }
  }

  return { places: all };
}

export function mapGooglePlace(
  place: GooglePlace,
  type: PlacesType,
  origin: { latitude: number; longitude: number },
): NormalizedPlace | null {
  const latitude = place.location?.latitude;
  const longitude = place.location?.longitude;
  if (typeof latitude !== 'number' || typeof longitude !== 'number') return null;

  const name = place.displayName?.text?.trim();
  if (!name) return null;

  const distanceMeters = haversineMeters(origin, { latitude, longitude });
  if (distanceMeters > MAX_RADIUS_METERS) return null;

  // Nearby Search does not expose a reliable "has ER" attribute. Never guess.
  // Only flag when types explicitly include a known emergency-room type token.
  const types = place.types ?? [];
  const hasEmergencyDept =
    type === 'hospital' && types.some((t) => t === 'emergency_room' || t === 'emergency')
      ? true
      : undefined;

  return {
    id: `google:${place.id ?? `${roundCoord(latitude)}:${roundCoord(longitude)}:${type}`}`,
    type,
    name,
    latitude,
    longitude,
    address: place.formattedAddress,
    phone: place.nationalPhoneNumber ?? place.internationalPhoneNumber,
    hasEmergencyDept,
    openNow: place.currentOpeningHours?.openNow,
    distanceMeters,
    source: 'google',
  };
}

type GooglePlace = {
  id?: string;
  displayName?: { text?: string };
  location?: { latitude?: number; longitude?: number };
  formattedAddress?: string;
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  types?: string[];
  primaryType?: string;
  currentOpeningHours?: { openNow?: boolean };
};

type GoogleNearbyResponse = {
  places?: GooglePlace[];
};
