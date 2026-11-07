import type { Coordinates } from '@/types/location';

const EARTH_RADIUS_METERS = 6_371_000;

export type BoundingBox = {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
};

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** Great-circle distance between two WGS84 coordinates, in meters. */
export function haversineMeters(a: Coordinates, b: Coordinates): number {
  const dLat = toRadians(b.latitude - a.latitude);
  const dLon = toRadians(b.longitude - a.longitude);
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.latitude);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);

  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon;

  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Axis-aligned bounding box around a point, sized to contain a circle of `radiusMeters`. */
export function boundingBox(lat: number, lng: number, radiusMeters: number): BoundingBox {
  const latDelta = (radiusMeters / EARTH_RADIUS_METERS) * (180 / Math.PI);
  const cosLat = Math.max(Math.cos(toRadians(lat)), 0.01);
  const lngDelta = (radiusMeters / (EARTH_RADIUS_METERS * cosLat)) * (180 / Math.PI);

  return {
    minLat: lat - latDelta,
    maxLat: lat + latDelta,
    minLng: lng - lngDelta,
    maxLng: lng + lngDelta,
  };
}

export function isWithinRadius(
  origin: Coordinates,
  point: Coordinates,
  radiusMeters: number,
): boolean {
  return haversineMeters(origin, point) <= radiusMeters;
}

/** Convert meters to approximate decimal degrees of latitude (SpotCrime radius units). */
export function metersToDegreeRadius(meters: number): number {
  return meters / 111_320;
}

export function pointInBoundingBox(lat: number, lng: number, box: BoundingBox): boolean {
  return lat >= box.minLat && lat <= box.maxLat && lng >= box.minLng && lng <= box.maxLng;
}
