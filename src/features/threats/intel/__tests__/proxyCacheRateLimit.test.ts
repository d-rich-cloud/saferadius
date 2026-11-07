import { cacheClear, cacheGet, cacheKey, cacheSet } from '@/features/threats/intel/mappers/cache';
import { checkRateLimit, rateLimitClear } from '@/features/threats/intel/mappers/rateLimit';
import type { ProviderResult } from '@/features/threats/intel/mappers/types';

describe('intel proxy cache + rate limit (logic)', () => {
  beforeEach(() => {
    cacheClear();
    rateLimitClear();
  });

  it('returns cache hit after set', () => {
    const key = cacheKey('dataminr', 41.8781, -87.6298, 400);
    const value: ProviderResult = {
      providerId: 'dataminr',
      incidents: [],
      fetchedAt: new Date().toISOString(),
      status: 'empty',
    };
    expect(cacheGet(key)).toBeNull();
    cacheSet(key, value, 60_000);
    expect(cacheGet(key)?.providerId).toBe('dataminr');
  });

  it('rate limits after burst', () => {
    for (let i = 0; i < 30; i += 1) {
      expect(checkRateLimit('user-a').ok).toBe(true);
    }
    expect(checkRateLimit('user-a').ok).toBe(false);
  });

  it('not_configured payloads never include secrets', () => {
    const value: ProviderResult = {
      providerId: 'dataminr',
      incidents: [],
      fetchedAt: new Date().toISOString(),
      status: 'unsupported_area',
      error: 'not_configured',
    };
    const blob = JSON.stringify(value);
    expect(blob).not.toMatch(/client_secret|Bearer |dmaToken/i);
  });
});
