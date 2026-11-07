import type { ProviderResult } from '@/types/threat';
import { getIntelProxyBaseUrl, getSupabase, isSupabaseConfigured } from '@/lib/supabase';
import { env } from '@/lib/env';

export type ProxyProviderId = 'dataminr' | 'citizen' | 'crimeometer' | 'spotcrime';

export type ProxyStatusResponse = {
  providers: Record<ProxyProviderId, boolean> & {
    places?: boolean;
    placesOsm?: boolean;
  };
  mocks?: boolean;
};

export async function fetchProxyStatus(): Promise<ProxyStatusResponse | null> {
  if (!isSupabaseConfigured()) return null;
  const base = getIntelProxyBaseUrl();
  if (!base) return null;

  const session = (await getSupabase().auth.getSession()).data.session;
  if (!session?.access_token) return null;

  const response = await fetch(`${base}/status`, {
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      apikey: env.supabaseAnonKey ?? '',
    },
  });
  if (!response.ok) return null;
  return (await response.json()) as ProxyStatusResponse;
}

export async function invokeIntelProxy(
  provider: ProxyProviderId,
  q: { lat: number; lng: number; radiusMeters: number; since: Date },
): Promise<ProviderResult> {
  const fetchedAt = new Date().toISOString();

  if (!isSupabaseConfigured()) {
    return {
      providerId: provider,
      incidents: [],
      fetchedAt,
      status: 'unsupported_area',
      error: 'not_configured',
    };
  }

  const session = (await getSupabase().auth.getSession()).data.session;
  if (!session?.access_token) {
    return {
      providerId: provider,
      incidents: [],
      fetchedAt,
      status: 'error',
      error: 'unauthorized',
    };
  }

  const base = getIntelProxyBaseUrl();
  if (!base) {
    return {
      providerId: provider,
      incidents: [],
      fetchedAt,
      status: 'unsupported_area',
      error: 'not_configured',
    };
  }

  const response = await fetch(`${base}/${provider}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      apikey: env.supabaseAnonKey ?? '',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      lat: q.lat,
      lng: q.lng,
      radiusMeters: q.radiusMeters,
      since: q.since.toISOString(),
    }),
  });

  if (response.status === 401) {
    return {
      providerId: provider,
      incidents: [],
      fetchedAt,
      status: 'error',
      error: 'unauthorized',
    };
  }

  const payload = (await response.json()) as ProviderResult & { error?: string };
  if (!response.ok && !payload.providerId) {
    return {
      providerId: provider,
      incidents: [],
      fetchedAt,
      status: 'error',
      error: payload.error ?? `HTTP ${response.status}`,
    };
  }

  // Ensure kind is set on every incident from proxy
  return {
    ...payload,
    providerId: payload.providerId ?? provider,
    incidents: (payload.incidents ?? []).map((incident) => ({
      ...incident,
      kind:
        incident.kind ??
        (provider === 'dataminr' || provider === 'citizen' ? 'realtime_intel' : 'official'),
    })),
  };
}

export function createProxyThreatProvider(
  id: ProxyProviderId,
  name: string,
  kind: 'official' | 'realtime_intel',
): import('@/types/threat').ThreatProvider {
  return {
    id,
    name,
    kind,
    supportsArea() {
      // Configuration is checked by the proxy (not_configured). Always "support" area
      // so the aggregator can surface status honestly.
      return true;
    },
    fetchIncidents: (q) => invokeIntelProxy(id, q),
  };
}
