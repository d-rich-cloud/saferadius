import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

import { cacheGet, cacheKey, cacheSet, TTL_MS } from '../_shared/cache.ts';
import { logError, logInfo, logWarn } from '../_shared/log.ts';
import { fetchCitizen } from '../_shared/providers/citizen.ts';
import { fetchCrimeometer } from '../_shared/providers/crimeometer.ts';
import { fetchDataminr } from '../_shared/providers/dataminr.ts';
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
          routes: ['dataminr', 'citizen', 'crimeometer', 'spotcrime', 'status'],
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
          },
          mocks: env.USE_INTEL_MOCKS === 'true',
        });
      }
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

    // Ensure secrets never leak in payload
    assertNoSecrets(result);
    return json(result);
  } catch (error) {
    logError('intel_proxy_unhandled', {
      message: error instanceof Error ? error.message : 'unknown',
    });
    return json({ error: 'internal_error' }, 500);
  }
});

function configuredDataminr(env: Record<string, string>): boolean {
  if (env.USE_INTEL_MOCKS === 'true') return true;
  return Boolean(env.DATAMINR_CLIENT_ID && env.DATAMINR_CLIENT_SECRET);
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

function assertNoSecrets(result: ProviderResult): void {
  const blob = JSON.stringify(result);
  if (/(Bearer\s+\S+)|client_secret|sk_live|dmaToken/i.test(blob)) {
    throw new Error('secret_leak_detected');
  }
}
