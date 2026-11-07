import type { EmergencyService, EmergencyServiceType } from '@/types/services';
import { haversineMeters } from '@/utils/geo';

const MAX_RADIUS_METERS = 16_000;

/** Shape matching Places API (New) Nearby Search place objects we request. */
export type GooglePlaceRaw = {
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

export function normalizeGooglePlace(
  place: GooglePlaceRaw,
  type: EmergencyServiceType,
  origin: { latitude: number; longitude: number },
): EmergencyService | null {
  const latitude = place.location?.latitude;
  const longitude = place.location?.longitude;
  if (typeof latitude !== 'number' || typeof longitude !== 'number') return null;

  const name = place.displayName?.text?.trim();
  if (!name) return null;

  const distanceMeters = haversineMeters(origin, { latitude, longitude });
  if (distanceMeters > MAX_RADIUS_METERS) return null;

  const types = place.types ?? [];
  // Never guess ER status — only when Google returns an explicit emergency type token.
  const hasEmergencyDept =
    type === 'hospital' && types.some((t) => t === 'emergency_room' || t === 'emergency')
      ? true
      : undefined;

  return {
    id: `google:${place.id ?? `${latitude}:${longitude}:${type}`}`,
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

export function normalizeGoogleNearbyResponse(
  places: GooglePlaceRaw[],
  type: EmergencyServiceType,
  origin: { latitude: number; longitude: number },
): EmergencyService[] {
  return places
    .map((p) => normalizeGooglePlace(p, type, origin))
    .filter((p): p is EmergencyService => p !== null)
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, 3);
}
