import {
  DEFAULT_FIRST_ALERT_FIELD_MAP,
  mapDataminrFirstAlert,
  partitionDataminrAlerts,
  type DataminrPulseAlert,
  type FirstAlertFieldMap,
} from '../dataminrMapper.ts';
import { logError, logInfo, logWarn } from '../log.ts';
import type { ProviderResult, ProxyQuery } from '../types.ts';

type TokenCache = { accessToken: string; expiresAt: number };
let tokenCache: TokenCache | null = null;

const TOKEN_URL = 'https://gateway.dataminr.com/auth/2/token';
const ALERTS_URL = 'https://gateway.dataminr.com/api/3/alerts';

export async function fetchDataminr(
  query: ProxyQuery,
  env: Record<string, string | undefined>,
  fetchImpl: typeof fetch = fetch,
): Promise<ProviderResult> {
  const fetchedAt = new Date().toISOString();
  const clientId = env.DATAMINR_CLIENT_ID?.trim();
  const clientSecret = env.DATAMINR_CLIENT_SECRET?.trim();
  const product = (env.DATAMINR_PRODUCT ?? 'pulse').toLowerCase();
  const listIds = env.DATAMINR_LIST_IDS?.trim();
  const useMocks = env.USE_INTEL_MOCKS === 'true';

  if (useMocks) {
    return mockDataminrResult(query, fetchedAt);
  }

  if (!clientId || !clientSecret) {
    return {
      providerId: 'dataminr',
      incidents: [],
      fetchedAt,
      status: 'unsupported_area',
      error: 'not_configured',
    };
  }

  try {
    if (product === 'first_alert') {
      return await fetchFirstAlert(query, env, fetchImpl, fetchedAt);
    }
    return await fetchPulse(query, { clientId, clientSecret, listIds }, fetchImpl, fetchedAt);
  } catch (error) {
    logError('dataminr_fetch_failed', {
      message: error instanceof Error ? error.message : 'unknown',
    });
    return {
      providerId: 'dataminr',
      incidents: [],
      fetchedAt,
      status: 'error',
      error: error instanceof Error ? error.message : 'dataminr_error',
    };
  }
}

async function fetchPulse(
  query: ProxyQuery,
  creds: { clientId: string; clientSecret: string; listIds?: string },
  fetchImpl: typeof fetch,
  fetchedAt: string,
): Promise<ProviderResult> {
  const token = await getAccessToken(creds.clientId, creds.clientSecret, fetchImpl);
  const alerts: DataminrPulseAlert[] = [];
  let cursor: string | undefined;
  let pages = 0;
  const maxPages = 5;

  while (pages < maxPages) {
    const params = new URLSearchParams({
      num: '40',
    });
    if (creds.listIds) params.set('lists', creds.listIds);
    if (cursor) params.set('from', cursor);

    const response = await fetchWithBackoff(
      `${ALERTS_URL}?${params.toString()}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      },
      fetchImpl,
    );

    if (!response.ok) {
      return {
        providerId: 'dataminr',
        incidents: [],
        fetchedAt,
        status: 'error',
        error: `HTTP ${response.status}`,
      };
    }

    const payload = await response.json();
    const page: DataminrPulseAlert[] = Array.isArray(payload)
      ? payload
      : Array.isArray(payload?.data)
        ? payload.data
        : [];

    if (page.length === 0) break;
    alerts.push(...page);
    const last = page[page.length - 1];
    cursor = last?.alertId != null ? String(last.alertId) : undefined;
    pages += 1;
    if (page.length < 40 || !cursor) break;
  }

  const sinceMs = Date.parse(query.since);
  const filtered = alerts.filter((a) => {
    const t = typeof a.eventTime === 'number' ? a.eventTime : Date.parse(String(a.eventTime ?? ''));
    const ms = t < 1e12 ? t * 1000 : t;
    return Number.isFinite(ms) && ms >= sinceMs;
  });

  const { incidents, droppedMissingCoordinates } = partitionDataminrAlerts(
    filtered,
    { latitude: query.lat, longitude: query.lng },
    query.radiusMeters,
  );

  logInfo('dataminr_pulse_ok', {
    pages,
    raw: filtered.length,
    kept: incidents.length,
    droppedMissingCoordinates,
  });

  const newestRecordAt =
    incidents.length > 0
      ? incidents.reduce((n, i) => (i.occurredAt > n ? i.occurredAt : n), incidents[0]!.occurredAt)
      : undefined;

  return {
    providerId: 'dataminr',
    incidents,
    newestRecordAt,
    fetchedAt,
    status: incidents.length === 0 ? 'empty' : 'ok',
    droppedMissingCoordinates,
  };
}

/**
 * First Alert — endpoint paths not publicly documented. Uses optional
 * DATAMINR_FIRST_ALERT_ALERTS_URL and DATAMINR_FIRST_ALERT_FIELD_MAP secrets.
 * Until those are set, returns not_configured rather than guessing URLs.
 */
async function fetchFirstAlert(
  query: ProxyQuery,
  env: Record<string, string | undefined>,
  fetchImpl: typeof fetch,
  fetchedAt: string,
): Promise<ProviderResult> {
  const alertsUrl = env.DATAMINR_FIRST_ALERT_ALERTS_URL?.trim();
  const clientId = env.DATAMINR_CLIENT_ID!.trim();
  const clientSecret = env.DATAMINR_CLIENT_SECRET!.trim();
  if (!alertsUrl) {
    logWarn('dataminr_first_alert_url_missing');
    return {
      providerId: 'dataminr',
      incidents: [],
      fetchedAt,
      status: 'unsupported_area',
      error: 'not_configured',
    };
  }

  let fieldMap: FirstAlertFieldMap = DEFAULT_FIRST_ALERT_FIELD_MAP;
  if (env.DATAMINR_FIRST_ALERT_FIELD_MAP) {
    try {
      fieldMap = {
        ...DEFAULT_FIRST_ALERT_FIELD_MAP,
        ...JSON.parse(env.DATAMINR_FIRST_ALERT_FIELD_MAP),
      };
    } catch {
      logWarn('dataminr_first_alert_field_map_invalid');
    }
  }

  const token = await getAccessToken(clientId, clientSecret, fetchImpl);
  const response = await fetchWithBackoff(
    alertsUrl,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    },
    fetchImpl,
  );
  if (!response.ok) {
    return {
      providerId: 'dataminr',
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
      : Array.isArray(payload?.alerts)
        ? payload.alerts
        : [];

  const origin = { latitude: query.lat, longitude: query.lng };
  const incidents = rows
    .map((row) => mapDataminrFirstAlert(row, fieldMap, origin, query.radiusMeters))
    .filter((x): x is NonNullable<typeof x> => x != null);

  return {
    providerId: 'dataminr',
    incidents,
    newestRecordAt: incidents[0]?.occurredAt,
    fetchedAt,
    status: incidents.length === 0 ? 'empty' : 'ok',
  };
}

async function getAccessToken(
  clientId: string,
  clientSecret: string,
  fetchImpl: typeof fetch,
): Promise<string> {
  if (tokenCache && Date.now() < tokenCache.expiresAt - 30_000) {
    return tokenCache.accessToken;
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: 'api_key',
  });

  const response = await fetchImpl(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  if (!response.ok) {
    throw new Error(`token_http_${response.status}`);
  }
  const json = await response.json();
  // Google docs: access_token; some probes mention dmaToken
  const accessToken = json.access_token || json.dmaToken;
  if (!accessToken) throw new Error('token_missing');
  const expireSec = Number(json.expire ?? json.expires_in ?? 3600);
  tokenCache = {
    accessToken,
    expiresAt: Date.now() + expireSec * 1000,
  };
  return accessToken;
}

async function fetchWithBackoff(
  url: string,
  init: RequestInit,
  fetchImpl: typeof fetch,
  attempts = 3,
): Promise<Response> {
  let last: Response | undefined;
  for (let i = 0; i < attempts; i += 1) {
    last = await fetchImpl(url, init);
    if (last.status !== 429) return last;
    const retryAfter = Number(last.headers.get('Retry-After') ?? '1');
    const waitMs = Math.min(10_000, Math.max(250, retryAfter * 1000) * (i + 1));
    logWarn('dataminr_rate_limited', { attempt: i + 1, waitMs });
    await new Promise((r) => setTimeout(r, waitMs));
  }
  return last!;
}

function mockDataminrResult(query: ProxyQuery, fetchedAt: string): ProviderResult {
  const alerts: DataminrPulseAlert[] = [
    {
      alertId: 'mock-dm-1',
      caption: 'Police activity reported near downtown',
      alertType: { name: 'Public Safety' },
      headerLabel: 'High',
      urgency: 2,
      eventTime: Date.now() - 5 * 60_000,
      eventLocation: {
        coordinates: [query.lat + 0.001, query.lng + 0.001],
      },
      expandAlertURL: 'https://example.invalid/dataminr/mock-dm-1',
    },
    {
      alertId: 'mock-dm-2',
      caption: 'Fire department responding to structure fire',
      alertType: { name: 'Fire' },
      urgency: 1,
      eventTime: Date.now() - 20 * 60_000,
      eventLocation: {
        coordinates: [query.lat - 0.002, query.lng + 0.0005],
      },
    },
    {
      alertId: 'mock-dm-nocords',
      caption: 'Alert without coordinates (should drop)',
      eventTime: Date.now(),
    },
  ];
  const { incidents, droppedMissingCoordinates } = partitionDataminrAlerts(
    alerts,
    { latitude: query.lat, longitude: query.lng },
    query.radiusMeters,
  );
  return {
    providerId: 'dataminr',
    incidents,
    newestRecordAt: incidents[0]?.occurredAt,
    fetchedAt,
    status: 'ok',
    droppedMissingCoordinates,
  };
}

/** Test helper */
export function clearDataminrTokenCache(): void {
  tokenCache = null;
}
