import type { ThreatIncident, ThreatProvider } from '@/types/threat';
import { categorizeOffense } from '@/utils/categorize';
import { boundingBox, pointInBoundingBox } from '@/utils/geo';
import { toIso } from '@/utils/time';

import {
  SOCRATA_CITY_CONFIGS,
  type SocrataCityConfig,
  type SocrataFieldMap,
} from '@/features/threats/providers/socrataConfig';

const DEFAULT_LIMIT = 200;

type RawRow = Record<string, unknown>;

export function createSocrataProvider(
  config: SocrataCityConfig,
  fetchImpl: typeof fetch = fetch,
): ThreatProvider {
  return {
    id: config.id,
    name: config.name,
    kind: 'official' as const,
    supportsArea(lat, lng) {
      return pointInBoundingBox(lat, lng, config.boundingBox);
    },
    async fetchIncidents({ lat, lng, radiusMeters, since }) {
      const fetchedAt = toIso(new Date());

      if (!pointInBoundingBox(lat, lng, config.boundingBox)) {
        return {
          providerId: config.id,
          incidents: [],
          fetchedAt,
          status: 'unsupported_area',
        };
      }

      try {
        const url = buildSocrataUrl(config, { lat, lng, radiusMeters, since });
        const response = await fetchWithRetry(fetchImpl, url);

        if (!response.ok) {
          return {
            providerId: config.id,
            incidents: [],
            fetchedAt,
            status: 'error',
            error: `HTTP ${response.status}`,
          };
        }

        const rows = (await response.json()) as unknown;
        if (!Array.isArray(rows)) {
          return {
            providerId: config.id,
            incidents: [],
            fetchedAt,
            status: 'error',
            error: 'Unexpected response shape',
          };
        }

        const incidents = rows
          .map((row) => mapSocrataRow(config, row as RawRow))
          .filter((item): item is ThreatIncident => item !== null);

        let newestRecordAt = newestOccurredAt(incidents);

        // If the lookback window is empty (common when city lag > 7 days), probe the
        // newest record in-area without a date filter so freshness stays honest.
        if (!newestRecordAt) {
          newestRecordAt = await probeNewestRecordAt(config, { lat, lng, radiusMeters }, fetchImpl);
        }

        return {
          providerId: config.id,
          incidents,
          newestRecordAt,
          fetchedAt,
          status: incidents.length === 0 ? 'empty' : 'ok',
        };
      } catch (error) {
        return {
          providerId: config.id,
          incidents: [],
          fetchedAt,
          status: 'error',
          error: error instanceof Error ? error.message : 'Unknown fetch error',
        };
      }
    },
  };
}

export function buildSocrataUrl(
  config: SocrataCityConfig,
  q: {
    lat: number;
    lng: number;
    radiusMeters: number;
    since?: Date;
    limit?: number;
  },
): string {
  const whereParts: string[] = [];

  if (config.geoMode === 'within_circle' && config.fields.location) {
    whereParts.push(
      `within_circle(${config.fields.location},${q.lat},${q.lng},${Math.ceil(q.radiusMeters)})`,
    );
  } else {
    const box = boundingBox(q.lat, q.lng, q.radiusMeters);
    whereParts.push(
      `${config.fields.latitude} >= ${box.minLat}`,
      `${config.fields.latitude} <= ${box.maxLat}`,
      `${config.fields.longitude} >= ${box.minLng}`,
      `${config.fields.longitude} <= ${box.maxLng}`,
    );
  }

  if (q.since) {
    const sinceIso = q.since.toISOString().replace(/\.\d{3}Z$/, '');
    whereParts.push(`${config.fields.date} >= '${sinceIso}'`);
  }

  const params = new URLSearchParams({
    $where: whereParts.join(' AND '),
    $order: `${config.fields.date} DESC`,
    $limit: String(q.limit ?? DEFAULT_LIMIT),
  });

  return `https://${config.domain}/resource/${config.datasetId}.json?${params.toString()}`;
}

/** Wider than the default 7-day UI window so lagged city feeds still report freshness. */
const NEWEST_PROBE_LOOKBACK_DAYS = 90;

async function fetchWithRetry(
  fetchImpl: typeof fetch,
  url: string,
  attempts = 2,
): Promise<Response> {
  let last: Response | undefined;
  for (let i = 0; i < attempts; i += 1) {
    last = await fetchImpl(url, { headers: { Accept: 'application/json' } });
    if (last.status !== 429 && last.status !== 503) {
      return last;
    }
    await new Promise((resolve) => setTimeout(resolve, 250 * (i + 1)));
  }
  return last!;
}

async function probeNewestRecordAt(
  config: SocrataCityConfig,
  q: { lat: number; lng: number; radiusMeters: number },
  fetchImpl: typeof fetch,
): Promise<string | undefined> {
  try {
    const since = new Date(Date.now() - NEWEST_PROBE_LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
    const url = buildSocrataUrl(config, { ...q, since, limit: 1 });
    const response = await fetchWithRetry(fetchImpl, url);
    if (!response.ok) {
      return undefined;
    }
    const rows = (await response.json()) as unknown;
    if (!Array.isArray(rows) || rows.length === 0) {
      return undefined;
    }
    const mapped = mapSocrataRow(config, rows[0] as RawRow);
    return mapped?.occurredAt;
  } catch {
    return undefined;
  }
}

export function mapSocrataRow(config: SocrataCityConfig, row: RawRow): ThreatIncident | null {
  const fields = config.fields;
  const sourceId = readString(row[fields.id]);
  const offense = readString(row[fields.offense]);
  const latitude = readNumber(row[fields.latitude]);
  const longitude = readNumber(row[fields.longitude]);
  const dateRaw = readString(row[fields.date]);

  if (!sourceId || !offense || latitude === null || longitude === null || !dateRaw) {
    return null;
  }

  if (latitude === 0 && longitude === 0) {
    return null;
  }

  const timeRaw = fields.time ? readString(row[fields.time]) : undefined;
  const occurredAt = combineDateAndTime(dateRaw, timeRaw);
  if (!occurredAt) {
    return null;
  }

  const descriptionField = fields.description ? readString(row[fields.description]) : undefined;
  const reportedAt = fields.reportedAt
    ? normalizeIso(readString(row[fields.reportedAt]))
    : undefined;

  const { category, severity } = categorizeOffense(offense);

  return {
    id: `${config.id}:${sourceId}`,
    type: offense,
    category,
    severity,
    description: descriptionField ? `${offense} — ${descriptionField}` : offense,
    latitude,
    longitude,
    occurredAt,
    reportedAt: reportedAt ?? undefined,
    source: config.id,
    sourceUrl: `${config.sourceUrlBase}.json?$where=${encodeURIComponent(`${fields.id}='${sourceId}'`)}`,
    confidence: config.confidence,
    kind: 'official',
  };
}

export function createAllSocrataProviders(fetchImpl: typeof fetch = fetch): ThreatProvider[] {
  return SOCRATA_CITY_CONFIGS.map((config) => createSocrataProvider(config, fetchImpl));
}

function newestOccurredAt(incidents: ThreatIncident[]): string | undefined {
  if (incidents.length === 0) {
    return undefined;
  }
  return incidents.reduce(
    (newest, item) => (item.occurredAt > newest ? item.occurredAt : newest),
    incidents[0]!.occurredAt,
  );
}

function readString(value: unknown): string | null {
  if (typeof value === 'string' && value.trim() && value !== '(null)') {
    return value.trim();
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  return null;
}

function readNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function normalizeIso(value: string | null): string | null {
  if (!value) {
    return null;
  }
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) {
    return null;
  }
  return new Date(parsed).toISOString();
}

/** Merge Socrata calendar_date + optional time text into an ISO timestamp. */
export function combineDateAndTime(dateRaw: string, timeRaw?: string | null): string | null {
  const dateParsed = Date.parse(dateRaw);
  if (Number.isNaN(dateParsed)) {
    return null;
  }

  if (!timeRaw || timeRaw === '(null)') {
    return new Date(dateParsed).toISOString();
  }

  // NYC style: "21:12:00" on a date that may already be midnight UTC-ish
  const timeMatch = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(timeRaw);
  if (!timeMatch) {
    return new Date(dateParsed).toISOString();
  }

  const base = new Date(dateParsed);
  base.setUTCHours(Number(timeMatch[1]), Number(timeMatch[2]), Number(timeMatch[3] ?? 0), 0);
  return base.toISOString();
}

/** Exported for tests — re-export field map type. */
export type { SocrataFieldMap };
