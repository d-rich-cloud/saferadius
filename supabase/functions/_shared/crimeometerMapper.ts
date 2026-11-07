import { categorizeOffense } from './categorize.ts';
import { haversineMeters } from './geo.ts';
import type { ThreatIncident } from './types.ts';

/**
 * Crimeometer v2 incident fields verified from https://www.crimeometer.com/crime-data-api
 * (2026-11-07).
 */
export type CrimeometerIncident = {
  incident_code?: string;
  incident_date?: string;
  incident_offense?: string;
  incident_offense_description?: string;
  incident_offense_detail_description?: string;
  incident_latitude?: number;
  incident_longitude?: number;
  incident_address?: string;
  incident_source_name?: string;
};

export function mapCrimeometerIncident(
  raw: CrimeometerIncident,
  origin?: { latitude: number; longitude: number },
  radiusMeters?: number,
): ThreatIncident | null {
  const id = raw.incident_code;
  const lat = Number(raw.incident_latitude);
  const lng = Number(raw.incident_longitude);
  const offense = raw.incident_offense || raw.incident_offense_description;
  if (!id || !offense || !Number.isFinite(lat) || !Number.isFinite(lng) || !raw.incident_date) {
    return null;
  }

  const occurredAt = new Date(raw.incident_date).toISOString();
  if (Number.isNaN(Date.parse(occurredAt))) return null;

  if (origin && radiusMeters != null) {
    const d = haversineMeters(origin, { latitude: lat, longitude: lng });
    if (d > radiusMeters) return null;
  }

  const { category, severity } = categorizeOffense(offense);
  const detail =
    raw.incident_offense_detail_description || raw.incident_offense_description || offense;

  return {
    id: `crimeometer:${id}`,
    type: offense,
    category,
    severity,
    description: raw.incident_address ? `${detail} — ${raw.incident_address}` : detail,
    latitude: lat,
    longitude: lng,
    occurredAt,
    source: 'crimeometer',
    confidence: 'medium',
    kind: 'official',
    distanceMeters: origin ? haversineMeters(origin, { latitude: lat, longitude: lng }) : undefined,
  };
}
