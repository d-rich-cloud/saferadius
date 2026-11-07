import { metersToDegreeRadius } from '../geo.ts';
import { logError } from '../log.ts';
import { mapSpotCrimeCrime, type SpotCrimeCrime } from '../spotCrimeMapper.ts';
import type { ProviderResult, ProxyQuery } from '../types.ts';

export async function fetchSpotCrime(
  query: ProxyQuery,
  env: Record<string, string | undefined>,
  fetchImpl: typeof fetch = fetch,
): Promise<ProviderResult> {
  const fetchedAt = new Date().toISOString();
  const key = env.SPOTCRIME_API_KEY?.trim();
  const useMocks = env.USE_INTEL_MOCKS === 'true';

  if (useMocks) {
    return mockSpotCrime(query, fetchedAt);
  }

  if (!key) {
    return {
      providerId: 'spotcrime',
      incidents: [],
      fetchedAt,
      status: 'unsupported_area',
      error: 'not_configured',
    };
  }

  try {
    const params = new URLSearchParams({
      lat: String(query.lat),
      lon: String(query.lng),
      radius: String(metersToDegreeRadius(query.radiusMeters)),
      key,
      since: query.since.slice(0, 10),
      max_records: '200',
      sort_by: 'date',
      sort_order: 'DESC',
    });

    const response = await fetchImpl(`https://api.spotcrime.com/crimes.json?${params.toString()}`, {
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
      return {
        providerId: 'spotcrime',
        incidents: [],
        fetchedAt,
        status: 'error',
        error: `HTTP ${response.status}`,
      };
    }

    const payload = await response.json();
    const crimes: SpotCrimeCrime[] = Array.isArray(payload?.crimes) ? payload.crimes : [];
    const origin = { latitude: query.lat, longitude: query.lng };
    const incidents = crimes
      .map((c) => mapSpotCrimeCrime(c, origin, query.radiusMeters))
      .filter((x): x is NonNullable<typeof x> => x != null);

    return {
      providerId: 'spotcrime',
      incidents,
      newestRecordAt: incidents[0]?.occurredAt,
      fetchedAt,
      status: incidents.length === 0 ? 'empty' : 'ok',
    };
  } catch (error) {
    logError('spotcrime_fetch_failed', {
      message: error instanceof Error ? error.message : 'unknown',
    });
    return {
      providerId: 'spotcrime',
      incidents: [],
      fetchedAt,
      status: 'error',
      error: error instanceof Error ? error.message : 'spotcrime_error',
    };
  }
}

function mockSpotCrime(query: ProxyQuery, fetchedAt: string): ProviderResult {
  const crime: SpotCrimeCrime = {
    cdid: 999001,
    type: 'Assault',
    date: '11/07/26 09:15 AM',
    address: '200 BLK MOCK AVE',
    lat: query.lat + 0.0004,
    lon: query.lng + 0.0003,
    link: 'https://example.invalid/spotcrime/999001',
  };
  const incident = mapSpotCrimeCrime(
    crime,
    { latitude: query.lat, longitude: query.lng },
    query.radiusMeters,
  );
  return {
    providerId: 'spotcrime',
    incidents: incident ? [incident] : [],
    newestRecordAt: incident?.occurredAt,
    fetchedAt,
    status: incident ? 'ok' : 'empty',
  };
}
