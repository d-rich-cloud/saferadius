import { categorizeOffense } from './categorize.ts';
import { haversineMeters } from './geo.ts';
import type { ThreatIncident, ThreatSeverity } from './types.ts';

/**
 * Dataminr Pulse alert shape (fields verified via Google SecOps / Chronicle
 * Dataminr Alerts parser mapping + gateway.dataminr.com endpoint docs, 2026-11).
 * First Alert public field docs were not available — see firstAlert mapper stub.
 */
export type DataminrPulseAlert = {
  alertId?: string | number;
  caption?: string;
  headline?: string;
  alertType?: { name?: string; id?: string; color?: string };
  cat?: { name?: string }[] | { name?: string };
  headerLabel?: string;
  urgency?: number | string;
  priority?: number | string;
  eventTime?: number | string;
  eventLocation?: {
    coordinates?: number[];
    name?: string;
    probability?: number;
  };
  expandAlertURL?: string;
  link?: string;
};

/**
 * Urgency/priority → severity mapping (documented for review with client).
 * Pulse often exposes alertType / headerLabel rather than a numeric urgency;
 * we accept numeric urgency/priority when present, else infer from labels.
 *
 * | Input | Severity |
 * | 1 or "critical"/"urgent"/"flash" | 5 |
 * | 2 or "high" | 4 |
 * | 3 or "medium"/"moderate" | 3 |
 * | 4 or "low" | 2 |
 * | else | categorizeOffense fallback |
 */
export function mapDataminrUrgencyToSeverity(alert: DataminrPulseAlert): ThreatSeverity {
  const numeric = Number(alert.urgency ?? alert.priority);
  if (Number.isFinite(numeric)) {
    if (numeric <= 1) return 5;
    if (numeric === 2) return 4;
    if (numeric === 3) return 3;
    if (numeric === 4) return 2;
    return 1;
  }

  const label = `${alert.headerLabel ?? ''} ${alert.alertType?.name ?? ''}`.toLowerCase();
  if (/(critical|urgent|flash|imminent)/.test(label)) return 5;
  if (/(high|severe)/.test(label)) return 4;
  if (/(medium|moderate)/.test(label)) return 3;
  if (/(low|info)/.test(label)) return 2;

  const typeLabel = categoryLabel(alert);
  return categorizeOffense(typeLabel).severity;
}

export function extractDataminrCoordinates(
  alert: DataminrPulseAlert,
): { latitude: number; longitude: number } | null {
  const coords = alert.eventLocation?.coordinates;
  if (!Array.isArray(coords) || coords.length < 2) return null;
  // Chronicle mapping: coordinates.0 = lat, coordinates.1 = lng
  const latitude = Number(coords[0]);
  const longitude = Number(coords[1]);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
    // Some feeds use [lng, lat] GeoJSON order — try swap if first looks like lng
    const swappedLat = Number(coords[1]);
    const swappedLng = Number(coords[0]);
    if (
      Number.isFinite(swappedLat) &&
      Number.isFinite(swappedLng) &&
      Math.abs(swappedLat) <= 90 &&
      Math.abs(swappedLng) <= 180
    ) {
      return { latitude: swappedLat, longitude: swappedLng };
    }
    return null;
  }
  return { latitude, longitude };
}

export function mapDataminrPulseAlert(
  alert: DataminrPulseAlert,
  origin?: { latitude: number; longitude: number },
  radiusMeters?: number,
): ThreatIncident | null {
  const id = alert.alertId != null ? String(alert.alertId) : null;
  if (!id) return null;

  const coords = extractDataminrCoordinates(alert);
  if (!coords) return null;

  if (origin && radiusMeters != null) {
    const d = haversineMeters(origin, coords);
    if (d > radiusMeters) return null;
  }

  const type = categoryLabel(alert) || 'Alert';
  const description = (alert.caption || alert.headline || type).trim();
  const occurredAt = parseEventTime(alert.eventTime);
  if (!occurredAt) return null;

  const { category } = categorizeOffense(type);
  const severity = mapDataminrUrgencyToSeverity(alert);

  return {
    id: `dataminr:${id}`,
    type,
    category,
    severity,
    description,
    latitude: coords.latitude,
    longitude: coords.longitude,
    occurredAt,
    source: 'dataminr',
    sourceUrl: alert.expandAlertURL || alert.link,
    confidence: 'medium',
    kind: 'realtime_intel',
    distanceMeters: origin ? haversineMeters(origin, coords) : undefined,
  };
}

/**
 * First Alert adapter — public field docs were not available as of 2026-11-07.
 * Accepts a configurable field map; defaults assume a Pulse-like shape until
 * the client provides First Alert schema from their account rep.
 */
export type FirstAlertFieldMap = {
  id: string;
  title: string;
  type?: string;
  lat: string;
  lng: string;
  timestamp: string;
  link?: string;
  urgency?: string;
};

export const DEFAULT_FIRST_ALERT_FIELD_MAP: FirstAlertFieldMap = {
  id: 'alertId',
  title: 'caption',
  type: 'alertType.name',
  lat: 'eventLocation.coordinates.0',
  lng: 'eventLocation.coordinates.1',
  timestamp: 'eventTime',
  link: 'expandAlertURL',
  urgency: 'urgency',
};

export function mapDataminrFirstAlert(
  raw: Record<string, unknown>,
  fieldMap: FirstAlertFieldMap = DEFAULT_FIRST_ALERT_FIELD_MAP,
  origin?: { latitude: number; longitude: number },
  radiusMeters?: number,
): ThreatIncident | null {
  const asPulse: DataminrPulseAlert = {
    alertId: dig(raw, fieldMap.id) as string | number | undefined,
    caption: dig(raw, fieldMap.title) as string | undefined,
    alertType: fieldMap.type ? { name: String(dig(raw, fieldMap.type) ?? '') } : undefined,
    eventTime: dig(raw, fieldMap.timestamp) as number | string | undefined,
    eventLocation: {
      coordinates: [Number(dig(raw, fieldMap.lat)), Number(dig(raw, fieldMap.lng))],
    },
    expandAlertURL: fieldMap.link ? (dig(raw, fieldMap.link) as string | undefined) : undefined,
    urgency: fieldMap.urgency
      ? (dig(raw, fieldMap.urgency) as number | string | undefined)
      : undefined,
  };
  return mapDataminrPulseAlert(asPulse, origin, radiusMeters);
}

export function partitionDataminrAlerts(
  alerts: DataminrPulseAlert[],
  origin: { latitude: number; longitude: number },
  radiusMeters: number,
): { incidents: ThreatIncident[]; droppedMissingCoordinates: number } {
  let droppedMissingCoordinates = 0;
  const incidents: ThreatIncident[] = [];
  for (const alert of alerts) {
    if (!extractDataminrCoordinates(alert)) {
      droppedMissingCoordinates += 1;
      continue;
    }
    const mapped = mapDataminrPulseAlert(alert, origin, radiusMeters);
    if (mapped) incidents.push(mapped);
  }
  return { incidents, droppedMissingCoordinates };
}

function categoryLabel(alert: DataminrPulseAlert): string {
  if (alert.alertType?.name) return alert.alertType.name;
  if (Array.isArray(alert.cat) && alert.cat[0]?.name) return alert.cat[0].name!;
  if (alert.cat && !Array.isArray(alert.cat) && alert.cat.name) return alert.cat.name;
  if (alert.headerLabel) return alert.headerLabel;
  return 'Alert';
}

function parseEventTime(value: number | string | undefined): string | null {
  if (value == null) return null;
  if (typeof value === 'number') {
    const ms = value < 1e12 ? value * 1000 : value;
    return new Date(ms).toISOString();
  }
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
}

function dig(obj: Record<string, unknown>, path: string): unknown {
  const parts = path.split('.');
  let cur: unknown = obj;
  for (const part of parts) {
    if (cur == null) return undefined;
    if (Array.isArray(cur) && /^\d+$/.test(part)) {
      cur = cur[Number(part)];
      continue;
    }
    if (typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}
