import { mapCrimeometerIncident, type CrimeometerIncident } from '../crimeometerMapper.ts';
import { logError } from '../log.ts';
import type { ProviderResult, ProxyQuery } from '../types.ts';

export async function fetchCrimeometer(
  query: ProxyQuery,
  env: Record<string, string | undefined>,
  fetchImpl: typeof fetch = fetch,
): Promise<ProviderResult> {
  const fetchedAt = new Date().toISOString();
  const apiKey = env.CRIMEOMETER_API_KEY?.trim();
  const useMocks = env.USE_INTEL_MOCKS === 'true';

  if (useMocks) {
    return mockCrimeometer(query, fetchedAt);
  }

  if (!apiKey) {
    return {
      providerId: 'crimeometer',
      incidents: [],
      fetchedAt,
      status: 'unsupported_area',
      error: 'not_configured',
    };
  }

  try {
    const distance = `${Math.max(1, Math.round(query.radiusMeters))}m`;
    const params = new URLSearchParams({
      lat: String(query.lat),
      lon: String(query.lng),
      datetime_ini: formatCrimeometerDate(query.since),
      datetime_end: formatCrimeometerDate(new Date().toISOString()),
      distance,
      page: '1',
    });

    const response = await fetchImpl(
      `https://api.crimeometer.com/v2/crime-incidents?${params.toString()}`,
      {
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
        },
      },
    );

    if (!response.ok) {
      return {
        providerId: 'crimeometer',
        incidents: [],
        fetchedAt,
        status: 'error',
        error: `HTTP ${response.status}`,
      };
    }

    const payload = await response.json();
    const rows: CrimeometerIncident[] = Array.isArray(payload?.incidents) ? payload.incidents : [];

    const origin = { latitude: query.lat, longitude: query.lng };
    const incidents = rows
      .map((row) => mapCrimeometerIncident(row, origin, query.radiusMeters))
      .filter((x): x is NonNullable<typeof x> => x != null);

    const newestRecordAt =
      incidents.length > 0
        ? incidents.reduce(
            (n, i) => (i.occurredAt > n ? i.occurredAt : n),
            incidents[0]!.occurredAt,
          )
        : undefined;

    return {
      providerId: 'crimeometer',
      incidents,
      newestRecordAt,
      fetchedAt,
      status: incidents.length === 0 ? 'empty' : 'ok',
    };
  } catch (error) {
    logError('crimeometer_fetch_failed', {
      message: error instanceof Error ? error.message : 'unknown',
    });
    return {
      providerId: 'crimeometer',
      incidents: [],
      fetchedAt,
      status: 'error',
      error: error instanceof Error ? error.message : 'crimeometer_error',
    };
  }
}

function formatCrimeometerDate(iso: string): string {
  // Docs example: "2019-01-01 00:00:00"
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

function mockCrimeometer(query: ProxyQuery, fetchedAt: string): ProviderResult {
  const raw: CrimeometerIncident = {
    incident_code: 'cm-mock-1',
    incident_date: new Date(Date.now() - 3 * 60 * 60_000).toISOString(),
    incident_offense: 'Theft',
    incident_offense_detail_description: 'Theft near simulated block',
    incident_latitude: query.lat + 0.0012,
    incident_longitude: query.lng - 0.0009,
    incident_address: '100 BLK MOCK ST',
    incident_source_name: 'Mock_PD',
  };
  const incident = mapCrimeometerIncident(
    raw,
    { latitude: query.lat, longitude: query.lng },
    query.radiusMeters,
  );
  return {
    providerId: 'crimeometer',
    incidents: incident ? [incident] : [],
    newestRecordAt: incident?.occurredAt,
    fetchedAt,
    status: incident ? 'ok' : 'empty',
  };
}
