import {
  DEFAULT_CITIZEN_FIELD_MAP,
  mapCitizenIncident,
  type CitizenFieldMap,
} from '../citizenMapper.ts';
import { logError, logWarn } from '../log.ts';
import type { ProviderResult, ProxyQuery } from '../types.ts';

export async function fetchCitizen(
  query: ProxyQuery,
  env: Record<string, string | undefined>,
  fetchImpl: typeof fetch = fetch,
): Promise<ProviderResult> {
  const fetchedAt = new Date().toISOString();
  const apiKey = env.CITIZEN_API_KEY?.trim();
  const baseUrl = env.CITIZEN_BASE_URL?.trim();
  const useMocks = env.USE_INTEL_MOCKS === 'true';

  if (useMocks && apiKey && baseUrl) {
    // Still require config for mock path only when explicitly testing mapper via fixtures elsewhere.
  }

  if (useMocks) {
    return mockCitizen(query, fetchedAt);
  }

  if (!apiKey || !baseUrl) {
    return {
      providerId: 'citizen',
      incidents: [],
      fetchedAt,
      status: 'unsupported_area',
      error: 'not_configured',
    };
  }

  let fieldMap: CitizenFieldMap = DEFAULT_CITIZEN_FIELD_MAP;
  if (env.CITIZEN_FIELD_MAP) {
    try {
      fieldMap = { ...DEFAULT_CITIZEN_FIELD_MAP, ...JSON.parse(env.CITIZEN_FIELD_MAP) };
    } catch {
      logWarn('citizen_field_map_invalid');
    }
  }

  try {
    // Enterprise path/query params are not public — expect CITIZEN_BASE_URL to be the
    // full incidents search URL template, or a base that accepts lat/lng/radius query params.
    const url = new URL(baseUrl);
    url.searchParams.set('lat', String(query.lat));
    url.searchParams.set('lng', String(query.lng));
    url.searchParams.set('radius_m', String(query.radiusMeters));
    url.searchParams.set('since', query.since);

    const response = await fetchImpl(url.toString(), {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'x-api-key': apiKey,
      },
    });

    if (!response.ok) {
      return {
        providerId: 'citizen',
        incidents: [],
        fetchedAt,
        status: 'error',
        error: `HTTP ${response.status}`,
      };
    }

    const payload = await response.json();
    const rows: Record<string, unknown>[] = Array.isArray(payload)
      ? payload
      : Array.isArray(payload?.data)
        ? payload.data
        : Array.isArray(payload?.incidents)
          ? payload.incidents
          : [];

    const origin = { latitude: query.lat, longitude: query.lng };
    const incidents = rows
      .map((row) => mapCitizenIncident(row, fieldMap, origin, query.radiusMeters))
      .filter((x): x is NonNullable<typeof x> => x != null);

    return {
      providerId: 'citizen',
      incidents,
      newestRecordAt: incidents[0]?.occurredAt,
      fetchedAt,
      status: incidents.length === 0 ? 'empty' : 'ok',
    };
  } catch (error) {
    logError('citizen_fetch_failed', {
      message: error instanceof Error ? error.message : 'unknown',
    });
    return {
      providerId: 'citizen',
      incidents: [],
      fetchedAt,
      status: 'error',
      error: error instanceof Error ? error.message : 'citizen_error',
    };
  }
}

function mockCitizen(query: ProxyQuery, fetchedAt: string): ProviderResult {
  const raw = {
    id: 'cit-mock-1',
    title: 'Suspicious activity reported by nearby users',
    category: 'suspicious',
    latitude: query.lat + 0.0008,
    longitude: query.lng - 0.0006,
    created_at: new Date(Date.now() - 8 * 60_000).toISOString(),
    url: 'https://example.invalid/citizen/cit-mock-1',
    severity: 3,
  };
  const incident = mapCitizenIncident(
    raw,
    DEFAULT_CITIZEN_FIELD_MAP,
    { latitude: query.lat, longitude: query.lng },
    query.radiusMeters,
  );
  return {
    providerId: 'citizen',
    incidents: incident ? [incident] : [],
    newestRecordAt: incident?.occurredAt,
    fetchedAt,
    status: incident ? 'ok' : 'empty',
  };
}
