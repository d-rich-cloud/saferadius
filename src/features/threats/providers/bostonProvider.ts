import type { ThreatIncident, ThreatProvider, ThreatSeverity } from '@/types/threat';
import { categorizeOffense } from '@/utils/categorize';
import { boundingBox, haversineMeters, isWithinRadius, pointInBoundingBox } from '@/utils/geo';
import { toIso } from '@/utils/time';

import {
  BOSTON_CKAN_CONFIG,
  type BostonCkanConfig,
} from '@/features/threats/providers/bostonConfig';

const DEFAULT_LIMIT = 200;
const NEWEST_PROBE_LOOKBACK_DAYS = 120;

type RawRow = Record<string, unknown>;

type CkanSqlResponse = {
  success?: boolean;
  result?: { records?: RawRow[] };
  error?: unknown;
};

export function createBostonProvider(
  config: BostonCkanConfig = BOSTON_CKAN_CONFIG,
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
        const url = buildBostonCkanSqlUrl(config, { lat, lng, radiusMeters, since });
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

        const body = (await response.json()) as CkanSqlResponse;
        if (!body.success || !Array.isArray(body.result?.records)) {
          return {
            providerId: config.id,
            incidents: [],
            fetchedAt,
            status: 'error',
            error: 'Unexpected CKAN response shape',
          };
        }

        const origin = { latitude: lat, longitude: lng };
        const incidents = body.result.records
          .map((row) => mapBostonRow(config, row))
          .filter((item): item is ThreatIncident => item !== null)
          .filter((item) =>
            isWithinRadius(
              origin,
              { latitude: item.latitude, longitude: item.longitude },
              radiusMeters,
            ),
          )
          .map((item) => ({
            ...item,
            distanceMeters: haversineMeters(origin, {
              latitude: item.latitude,
              longitude: item.longitude,
            }),
          }));

        let newestRecordAt = newestOccurredAt(incidents);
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

export function buildBostonCkanSqlUrl(
  config: BostonCkanConfig,
  q: {
    lat: number;
    lng: number;
    radiusMeters: number;
    since?: Date;
    limit?: number;
  },
): string {
  const box = boundingBox(q.lat, q.lng, q.radiusMeters);
  const sinceClause = q.since
    ? ` AND "OCCURRED_ON_DATE" >= '${q.since
        .toISOString()
        .replace('T', ' ')
        .replace(/\.\d{3}Z$/, '+00')}'`
    : '';

  // Lat/Long are stored as text in the datastore — cast for numeric filters.
  const sql = [
    'SELECT "INCIDENT_NUMBER", "OFFENSE_CODE", "OFFENSE_DESCRIPTION", "OCCURRED_ON_DATE",',
    '"Lat", "Long", "STREET", "SHOOTING", "DISTRICT", "Location"',
    `FROM "${config.resourceId}"`,
    'WHERE "Lat" IS NOT NULL AND "Lat" <> \'\'',
    'AND "Long" IS NOT NULL AND "Long" <> \'\'',
    `AND CAST("Lat" AS float8) BETWEEN ${box.minLat} AND ${box.maxLat}`,
    `AND CAST("Long" AS float8) BETWEEN ${box.minLng} AND ${box.maxLng}`,
    sinceClause.trim(),
    'ORDER BY "OCCURRED_ON_DATE" DESC',
    `LIMIT ${q.limit ?? DEFAULT_LIMIT}`,
  ]
    .filter(Boolean)
    .join(' ');

  const params = new URLSearchParams({ sql });
  return `https://${config.domain}/api/3/action/datastore_search_sql?${params.toString()}`;
}

export function mapBostonRow(config: BostonCkanConfig, row: RawRow): ThreatIncident | null {
  const sourceId = readString(row.INCIDENT_NUMBER);
  const offense = readString(row.OFFENSE_DESCRIPTION);
  const latitude = readNumber(row.Lat);
  const longitude = readNumber(row.Long);
  const dateRaw = readString(row.OCCURRED_ON_DATE);

  if (!sourceId || !offense || latitude === null || longitude === null || !dateRaw) {
    return null;
  }
  if (latitude === 0 && longitude === 0) {
    return null;
  }

  const occurredAt = normalizeIso(dateRaw);
  if (!occurredAt) {
    return null;
  }

  const shooting = isShootingFlag(row.SHOOTING);
  const offenseForClassify =
    shooting && !/shooting/i.test(offense) ? `SHOOTING — ${offense}` : offense;
  const { category, severity } = categorizeOffense(offenseForClassify);
  const finalSeverity: ThreatSeverity = shooting ? 5 : severity;

  const street = readString(row.STREET);
  const description = street ? `${offense} — ${street.split('\n')[0]!.trim()}` : offense;

  return {
    id: `${config.id}:${sourceId}`,
    type: offense,
    category,
    severity: finalSeverity,
    description,
    latitude,
    longitude,
    occurredAt,
    source: config.id,
    sourceUrl: `${config.sourceUrlBase}/resource/${config.resourceId}`,
    confidence: config.confidence,
    kind: 'official',
  };
}

async function probeNewestRecordAt(
  config: BostonCkanConfig,
  q: { lat: number; lng: number; radiusMeters: number },
  fetchImpl: typeof fetch,
): Promise<string | undefined> {
  try {
    const since = new Date(Date.now() - NEWEST_PROBE_LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
    const url = buildBostonCkanSqlUrl(config, { ...q, since, limit: 1 });
    const response = await fetchWithRetry(fetchImpl, url);
    if (!response.ok) return undefined;
    const body = (await response.json()) as CkanSqlResponse;
    const row = body.result?.records?.[0];
    if (!row) return undefined;
    return mapBostonRow(config, row)?.occurredAt;
  } catch {
    return undefined;
  }
}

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

function newestOccurredAt(incidents: ThreatIncident[]): string | undefined {
  if (incidents.length === 0) return undefined;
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
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function normalizeIso(value: string): string | null {
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toISOString();
}

function isShootingFlag(value: unknown): boolean {
  if (value === true || value === 1) return true;
  if (typeof value === 'string') {
    const v = value.trim().toLowerCase();
    return v === '1' || v === 'y' || v === 'yes' || v === 'true';
  }
  return false;
}
