import type { EmergencyService, EmergencyServiceType } from '@/types/services';

export const PLACES_MAX_RADIUS_METERS = 16_000; // ~10 miles
export const PLACES_REFETCH_MOVE_METERS = 500;
export const PLACES_GRID_METERS = 1_000;

/** Round lat/lng to ~1 km grid cell for server/client cache keys. */
export function placesGridCell(lat: number, lng: number): { lat: number; lng: number } {
  // ~0.009 degrees latitude ≈ 1 km
  const step = 0.009;
  return {
    lat: Math.round(lat / step) * step,
    lng: Math.round(lng / step) * step,
  };
}

export function nearestOfType(
  services: EmergencyService[],
  type: EmergencyServiceType,
  n = 3,
): EmergencyService[] {
  return services
    .filter((s) => s.type === type)
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, n);
}

export function nearestHospitalWithEr(services: EmergencyService[]): EmergencyService | null {
  return (
    services
      .filter((s) => s.type === 'hospital' && s.hasEmergencyDept === true)
      .sort((a, b) => a.distanceMeters - b.distanceMeters)[0] ?? null
  );
}

export function nearestPolice(services: EmergencyService[]): EmergencyService | null {
  return nearestOfType(services, 'police', 1)[0] ?? null;
}
