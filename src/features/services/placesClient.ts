import type { EmergencyService, PlacesProviderStatus } from '@/types/services';
import { env } from '@/lib/env';
import { getIntelProxyBaseUrl, getSupabase, isSupabaseConfigured } from '@/lib/supabase';

export type PlacesResponse = {
  services: EmergencyService[];
  source: 'google' | 'osm';
  attribution: string;
  fetchedAt?: string;
  cached?: boolean;
  error?: string;
};

export async function fetchEmergencyServices(lat: number, lng: number): Promise<PlacesResponse> {
  const fetchedAt = new Date().toISOString();
  if (!isSupabaseConfigured()) {
    return {
      services: [],
      source: 'osm',
      attribution: '© OpenStreetMap contributors',
      fetchedAt,
      error: 'not_configured',
    };
  }

  const session = (await getSupabase().auth.getSession()).data.session;
  if (!session?.access_token) {
    return {
      services: [],
      source: 'osm',
      attribution: '© OpenStreetMap contributors',
      fetchedAt,
      error: 'unauthorized',
    };
  }

  const base = getIntelProxyBaseUrl();
  if (!base) {
    return {
      services: [],
      source: 'osm',
      attribution: '© OpenStreetMap contributors',
      fetchedAt,
      error: 'not_configured',
    };
  }

  // Prefer Google via /places (proxy falls back to OSM when key missing/fails)
  const response = await fetch(`${base}/places`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      apikey: env.supabaseAnonKey ?? '',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ lat, lng }),
  });

  const payload = (await response.json()) as PlacesResponse & { error?: string };
  if (!response.ok) {
    return {
      services: [],
      source: 'osm',
      attribution: '© OpenStreetMap contributors',
      fetchedAt,
      error: payload.error ?? `HTTP ${response.status}`,
    };
  }

  return {
    services: payload.services ?? [],
    source: payload.source ?? 'osm',
    attribution:
      payload.attribution ??
      (payload.source === 'google' ? 'Google' : '© OpenStreetMap contributors'),
    fetchedAt: payload.fetchedAt ?? fetchedAt,
    cached: payload.cached,
    error: payload.error,
  };
}

export async function fetchPlacesStatus(): Promise<{
  places: PlacesProviderStatus;
  placesOsm: boolean;
} | null> {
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
  const data = (await response.json()) as {
    providers?: { places?: boolean; placesOsm?: boolean };
  };
  return {
    places: data.providers?.places ? 'google' : 'osm',
    placesOsm: data.providers?.placesOsm !== false,
  };
}
