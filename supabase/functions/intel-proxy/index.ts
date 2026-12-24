import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

import { cacheGet, cacheKey, cacheSet, TTL_MS } from '../_shared/cache.ts';
import { logError, logInfo, logWarn } from '../_shared/log.ts';
import {
  placesCacheGet,
  placesCacheSet,
  placesGridKey,
  PLACES_TTL_MS,
} from '../_shared/placesCache.ts';
import { fetchCitizen } from '../_shared/providers/citizen.ts';
import { fetchCrimeometer } from '../_shared/providers/crimeometer.ts';
import { fetchDataminr } from '../_shared/providers/dataminr.ts';
import { fetchGooglePlaces } from '../_shared/providers/placesGoogle.ts';
import { fetchOsmPlaces } from '../_shared/providers/placesOsm.ts';
import { fetchSpotCrime } from '../_shared/providers/spotcrime.ts';
import { checkRateLimit } from '../_shared/rateLimit.ts';
import type { ProviderResult, ProxyQuery } from '../_shared/types.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

type ProviderName = 'dataminr' | 'citizen' | 'crimeometer' | 'spotcrime';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    // Paths: /intel-proxy/dataminr | /functions/v1/intel-proxy/dataminr | .../status
    const parts = url.pathname.split('/').filter(Boolean);
    const leaf = parts[parts.length - 1] ?? '';

    const authHeader = req.headers.get('Authorization') ?? '';
    if (!authHeader.startsWith('Bearer ')) {
      return json({ error: 'unauthorized' }, 401);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnon = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    if (!supabaseUrl || !supabaseAnon) {
      logError('supabase_env_missing');
      return json({ error: 'server_misconfigured' }, 500);
    }

    const supabase = createClient(supabaseUrl, supabaseAnon, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      return json({ error: 'unauthorized' }, 401);
    }

    const { data: sessionActive, error: sessionError } =
      await supabase.rpc('caller_session_active');
    if (sessionError || sessionActive !== true) {
      return json({ error: 'unauthorized' }, 401);
    }

    const userId = userData.user.id;
    const rate = checkRateLimit(userId);
    if (!rate.ok) {
      logWarn('rate_limited', { userId });
      return json({ error: 'rate_limited', retryAfterSec: rate.retryAfterSec }, 429);
    }

    const env = Deno.env.toObject();

    if (leaf === 'status' || leaf === 'intel-proxy') {
      if (leaf === 'intel-proxy' && req.method === 'GET') {
        return json({
          ok: true,
          routes: [
            'dataminr',
            'citizen',
            'crimeometer',
            'spotcrime',
            'places',
            'places-osm',
            'status',
          ],
        });
      }
      if (leaf === 'status') {
        return json({
          providers: {
            dataminr: configuredDataminr(env),
            citizen:
              Boolean(env.CITIZEN_API_KEY && env.CITIZEN_BASE_URL) ||
              env.USE_INTEL_MOCKS === 'true',
            crimeometer: Boolean(env.CRIMEOMETER_API_KEY) || env.USE_INTEL_MOCKS === 'true',
            spotcrime: Boolean(env.SPOTCRIME_API_KEY) || env.USE_INTEL_MOCKS === 'true',
            places: Boolean(env.GOOGLE_PLACES_API_KEY) || env.USE_INTEL_MOCKS === 'true',
            placesOsm: true,
          },
          mocks: env.USE_INTEL_MOCKS === 'true',
        });
      }
    }

    if (leaf === 'places' || leaf === 'places-osm') {
      if (req.method !== 'POST') {
        return json({ error: 'method_not_allowed' }, 405);
      }
      const body = await req.json();
      const lat = Number(body.lat);
      const lng = Number(body.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        return json({ error: 'invalid_query' }, 400);
      }
      return handlePlaces(leaf, lat, lng, env, userId);
    }

    const provider = leaf as ProviderName;
    if (!['dataminr', 'citizen', 'crimeometer', 'spotcrime'].includes(provider)) {
      return json({ error: 'not_found' }, 404);
    }

    const body = req.method === 'POST' ? await req.json() : {};
    const query = parseQuery(body);
    if (!query) {
      return json({ error: 'invalid_query' }, 400);
    }

    const key = cacheKey(provider, query.lat, query.lng, query.radiusMeters);
    const cached = cacheGet(key);
    if (cached) {
      logInfo('cache_hit', { provider, userId });
      return json({ ...cached, cached: true });
    }

    logInfo('cache_miss', { provider, userId });
    const result = await dispatch(provider, query, env);
    const ttl = TTL_MS[provider];
    if (result.status === 'ok' || result.status === 'empty') {
      cacheSet(key, result, ttl);
    }

    assertNoSecrets(result);
    return json(result);
  } catch (error) {
    logError('intel_proxy_unhandled', {
      message: error instanceof Error ? error.message : 'unknown',
    });
    return json({ error: 'internal_error' }, 500);
  }
});

async function handlePlaces(
  leaf: 'places' | 'places-osm',
  lat: number,
  lng: number,
  env: Record<string, string>,
  userId: string,
): Promise<Response> {
  const preferGoogle = leaf === 'places';
  const providerKey = preferGoogle ? 'google' : 'osm';
  const cacheKeyValue = placesGridKey(providerKey, lat, lng);
  const cached = placesCacheGet<{
    services: unknown[];
    source: string;
    attribution: string;
  }>(cacheKeyValue);
  if (cached) {
    logInfo('places_cache_hit', { provider: providerKey, userId });
    return json({ ...cached, cached: true });
  }

  if (preferGoogle) {
    const apiKey = env.GOOGLE_PLACES_API_KEY;
    if (!apiKey) {
      logInfo('places_google_missing_fallback_osm', { userId });
      return handlePlaces('places-osm', lat, lng, env, userId);
    }
    const result = await fetchGooglePlaces(lat, lng, apiKey);
    if (result.error || result.places.length === 0) {
      logWarn('places_google_fallback_osm', { error: result.error, userId });
      return handlePlaces('places-osm', lat, lng, env, userId);
    }
    const payload = {
      services: result.places,
      source: 'google' as const,
      attribution: 'Google',
      fetchedAt: new Date().toISOString(),
    };
    placesCacheSet(cacheKeyValue, payload, PLACES_TTL_MS);
    assertNoSecrets(payload);
    return json(payload);
  }

  const osm = await fetchOsmPlaces(lat, lng);
  if (osm.error) {
    return json({
      services: [],
      source: 'osm',
      attribution: '© OpenStreetMap contributors',
      error: osm.error,
      fetchedAt: new Date().toISOString(),
    });
  }
  const payload = {
    services: osm.places,
    source: 'osm' as const,
    attribution: '© OpenStreetMap contributors',
    fetchedAt: new Date().toISOString(),
  };
  placesCacheSet(cacheKeyValue, payload, PLACES_TTL_MS);
  return json(payload);
}

function configuredDataminr(env: Record<string, string>): boolean {
  if (env.USE_INTEL_MOCKS === 'true') return true;
  if (!env.DATAMINR_CLIENT_ID?.trim() || !env.DATAMINR_CLIENT_SECRET?.trim()) return false;
  const product = (env.DATAMINR_PRODUCT ?? 'pulse').toLowerCase();
  // First Alert needs its alerts URL; don't report "configured" without it.
  if (product === 'first_alert') {
    return Boolean(env.DATAMINR_FIRST_ALERT_ALERTS_URL?.trim());
  }
  return true;
}

async function dispatch(
  provider: ProviderName,
  query: ProxyQuery,
  env: Record<string, string>,
): Promise<ProviderResult> {
  switch (provider) {
    case 'dataminr':
      return fetchDataminr(query, env);
    case 'citizen':
      return fetchCitizen(query, env);
    case 'crimeometer':
      return fetchCrimeometer(query, env);
    case 'spotcrime':
      return fetchSpotCrime(query, env);
  }
}

function parseQuery(body: Record<string, unknown>): ProxyQuery | null {
  const lat = Number(body.lat);
  const lng = Number(body.lng);
  const radiusMeters = Number(body.radiusMeters);
  const since = typeof body.since === 'string' ? body.since : '';
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(radiusMeters) || !since) {
    return null;
  }
  return { lat, lng, radiusMeters, since };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function assertNoSecrets(result: unknown): void {
  const blob = JSON.stringify(result);
  if (/(Bearer\s+\S+)|client_secret|sk_live|dmaToken|AIza[0-9A-Za-z_-]{20,}/i.test(blob)) {
    throw new Error('secret_leak_detected');
  }
}
