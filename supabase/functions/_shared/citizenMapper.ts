import { categorizeOffense } from './categorize.ts';
import { haversineMeters } from './geo.ts';
import type { ThreatIncident, ThreatSeverity } from './types.ts';

/**
 * Citizen Enterprise field map — filled from official enterprise docs once access
 * is granted. Stored as JSON in secret CITIZEN_FIELD_MAP.
 */
export type CitizenFieldMap = {
  id: string;
  title: string;
  category?: string;
  lat: string;
  lng: string;
  timestamp: string;
  link?: string;
  severity?: string;
};

export const DEFAULT_CITIZEN_FIELD_MAP: CitizenFieldMap = {
  id: 'id',
  title: 'title',
  category: 'category',
  lat: 'latitude',
  lng: 'longitude',
  timestamp: 'created_at',
  link: 'url',
  severity: 'severity',
};

export function mapCitizenIncident(
  raw: Record<string, unknown>,
  fieldMap: CitizenFieldMap = DEFAULT_CITIZEN_FIELD_MAP,
  origin?: { latitude: number; longitude: number },
  radiusMeters?: number,
): ThreatIncident | null {
  const id = String(dig(raw, fieldMap.id) ?? '');
  const title = String(dig(raw, fieldMap.title) ?? '');
  const lat = Number(dig(raw, fieldMap.lat));
  const lng = Number(dig(raw, fieldMap.lng));
  const ts = dig(raw, fieldMap.timestamp);
  if (!id || !title || !Number.isFinite(lat) || !Number.isFinite(lng) || ts == null) {
    return null;
  }

  const occurredAt =
    typeof ts === 'number'
      ? new Date(ts < 1e12 ? ts * 1000 : ts).toISOString()
      : new Date(String(ts)).toISOString();
  if (Number.isNaN(Date.parse(occurredAt))) return null;

  if (origin && radiusMeters != null) {
    const d = haversineMeters(origin, { latitude: lat, longitude: lng });
    if (d > radiusMeters) return null;
  }

  const categoryLabel = fieldMap.category ? String(dig(raw, fieldMap.category) ?? title) : title;
  const { category, severity: fallbackSeverity } = categorizeOffense(categoryLabel);
  const severityRaw = fieldMap.severity ? Number(dig(raw, fieldMap.severity)) : NaN;
  const severity: ThreatSeverity = (
    Number.isFinite(severityRaw) && severityRaw >= 1 && severityRaw <= 5
      ? severityRaw
      : fallbackSeverity
  ) as ThreatSeverity;

  return {
    id: `citizen:${id}`,
    type: categoryLabel,
    category,
    severity,
    description: title,
    latitude: lat,
    longitude: lng,
    occurredAt,
    source: 'citizen',
    sourceUrl: fieldMap.link ? String(dig(raw, fieldMap.link) ?? '') || undefined : undefined,
    confidence: 'medium',
    kind: 'realtime_intel',
    distanceMeters: origin ? haversineMeters(origin, { latitude: lat, longitude: lng }) : undefined,
  };
}

function dig(obj: Record<string, unknown>, path: string): unknown {
  const parts = path.split('.');
  let cur: unknown = obj;
  for (const part of parts) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}
