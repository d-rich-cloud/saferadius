import { categorizeOffense } from './categorize.ts';
import { haversineMeters } from './geo.ts';
import type { ThreatIncident } from './types.ts';

/** SpotCrime crimes.json item — verified from https://spotcrime.io/api/docs */
export type SpotCrimeCrime = {
  cdid: number | string;
  type: string;
  date: string;
  address?: string;
  link?: string;
  lat: number;
  lon: number;
};

export function parseSpotCrimeDate(value: string): string | null {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{2})\s+(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(value.trim());
  if (!match) return null;
  const month = Number(match[1]);
  const day = Number(match[2]);
  let year = Number(match[3]);
  year += year >= 70 ? 1900 : 2000;
  let hour = Number(match[4]);
  const minute = Number(match[5]);
  const meridiem = match[6]!.toUpperCase();
  if (meridiem === 'PM' && hour < 12) hour += 12;
  if (meridiem === 'AM' && hour === 12) hour = 0;
  return new Date(Date.UTC(year, month - 1, day, hour, minute, 0)).toISOString();
}

export function mapSpotCrimeCrime(
  crime: SpotCrimeCrime,
  origin?: { latitude: number; longitude: number },
  radiusMeters?: number,
): ThreatIncident | null {
  if (crime.cdid == null || !crime.type || !crime.date) return null;
  if (typeof crime.lat !== 'number' || typeof crime.lon !== 'number') return null;
  const occurredAt = parseSpotCrimeDate(crime.date);
  if (!occurredAt) return null;

  if (origin && radiusMeters != null) {
    const d = haversineMeters(origin, {
      latitude: crime.lat,
      longitude: crime.lon,
    });
    if (d > radiusMeters) return null;
  }

  const { category, severity } = categorizeOffense(crime.type);
  return {
    id: `spotcrime:${crime.cdid}`,
    type: crime.type,
    category,
    severity,
    description: crime.address ? `${crime.type} — ${crime.address}` : crime.type,
    latitude: crime.lat,
    longitude: crime.lon,
    occurredAt,
    source: 'spotcrime',
    sourceUrl: crime.link,
    confidence: 'medium',
    kind: 'official',
    distanceMeters: origin
      ? haversineMeters(origin, { latitude: crime.lat, longitude: crime.lon })
      : undefined,
  };
}
