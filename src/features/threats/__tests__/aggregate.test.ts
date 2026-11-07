import {
  computeFreshness,
  dedupeIncidents,
  getThreats,
  PROVIDER_TIMEOUT_MS,
} from '@/features/threats/aggregate';
import type { ProviderResult, ThreatIncident, ThreatProvider } from '@/types/threat';

function incident(overrides: Partial<ThreatIncident> & Pick<ThreatIncident, 'id'>): ThreatIncident {
  return {
    type: 'THEFT',
    category: 'property',
    severity: 2,
    description: 'THEFT',
    latitude: 41.8781,
    longitude: -87.6298,
    occurredAt: '2026-11-07T10:00:00.000Z',
    source: 'test',
    confidence: 'medium',
    kind: 'official',
    ...overrides,
  };
}

function fakeProvider(id: string, impl: ThreatProvider['fetchIncidents']): ThreatProvider {
  return {
    id,
    name: id,
    kind: 'official',
    supportsArea: () => true,
    fetchIncidents: impl,
  };
}

describe('dedupeIncidents', () => {
  it('keeps higher-confidence duplicate and merges sourceUrl', () => {
    const low = incident({
      id: 'a',
      confidence: 'low',
      sourceUrl: undefined,
      latitude: 41.8781,
      longitude: -87.6298,
      occurredAt: '2026-11-07T10:00:00.000Z',
    });
    const high = incident({
      id: 'b',
      confidence: 'high',
      sourceUrl: 'https://example.com/b',
      latitude: 41.87812,
      longitude: -87.62982,
      occurredAt: '2026-11-07T10:10:00.000Z',
    });

    const result = dedupeIncidents([low, high]);
    expect(result).toHaveLength(1);
    expect(result[0]?.id).toBe('b');
    expect(result[0]?.sourceUrl).toBe('https://example.com/b');
  });

  it('does not dedupe different categories', () => {
    const a = incident({ id: 'a', category: 'violent', type: 'ASSAULT' });
    const b = incident({
      id: 'b',
      category: 'property',
      type: 'THEFT',
      latitude: 41.87812,
      longitude: -87.62982,
    });
    expect(dedupeIncidents([a, b])).toHaveLength(2);
  });
});

describe('computeFreshness', () => {
  const now = new Date('2026-11-07T12:00:00.000Z');

  it('returns fresh / delayed / stale from newestIncidentAt', () => {
    expect(
      computeFreshness({
        incidents: [incident({ id: '1', occurredAt: '2026-11-07T10:00:00.000Z' })],
        providerResults: [
          {
            providerId: 'socrata-chicago',
            incidents: [],
            fetchedAt: now.toISOString(),
            status: 'ok',
          },
        ],
        newestIncidentAt: '2026-11-07T10:00:00.000Z',
        now,
      }),
    ).toBe('fresh');

    expect(
      computeFreshness({
        incidents: [],
        providerResults: [
          {
            providerId: 'socrata-chicago',
            incidents: [],
            newestRecordAt: '2026-11-07T00:00:00.000Z',
            fetchedAt: now.toISOString(),
            status: 'empty',
          },
        ],
        now,
      }),
    ).toBe('delayed');

    expect(
      computeFreshness({
        incidents: [],
        providerResults: [
          {
            providerId: 'socrata-chicago',
            incidents: [],
            newestRecordAt: '2026-11-05T00:00:00.000Z',
            fetchedAt: now.toISOString(),
            status: 'empty',
          },
        ],
        now,
      }),
    ).toBe('stale');
  });

  it('returns none when no real coverage', () => {
    expect(
      computeFreshness({
        incidents: [],
        providerResults: [],
        now,
      }),
    ).toBe('none');
  });

  it('returns mock when only mock data is used', () => {
    expect(
      computeFreshness({
        incidents: [incident({ id: 'm1', source: 'mock', occurredAt: now.toISOString() })],
        providerResults: [
          {
            providerId: 'mock',
            incidents: [],
            fetchedAt: now.toISOString(),
            status: 'ok',
          },
        ],
        newestIncidentAt: now.toISOString(),
        now,
      }),
    ).toBe('mock');
  });
});

describe('getThreats', () => {
  it('sorts by occurredAt descending and filters by radius', async () => {
    const originLat = 41.8781;
    const originLng = -87.6298;
    const near = incident({
      id: 'near',
      latitude: originLat + 100 / 111_320,
      longitude: originLng,
      occurredAt: '2026-11-07T08:00:00.000Z',
    });
    const far = incident({
      id: 'far',
      latitude: originLat + 1000 / 111_320,
      longitude: originLng,
      occurredAt: '2026-11-07T11:00:00.000Z',
    });
    const newerNear = incident({
      id: 'newer',
      latitude: originLat + 50 / 111_320,
      longitude: originLng,
      occurredAt: '2026-11-07T11:30:00.000Z',
    });

    const provider = fakeProvider('p1', async () => ({
      providerId: 'p1',
      incidents: [near, far, newerNear],
      newestRecordAt: newerNear.occurredAt,
      fetchedAt: '2026-11-07T12:00:00.000Z',
      status: 'ok',
    }));

    const result = await getThreats({
      lat: originLat,
      lng: originLng,
      radiusMeters: 240,
      providers: [provider],
      now: new Date('2026-11-07T12:00:00.000Z'),
    });

    expect(result.incidents.map((item) => item.id)).toEqual(['newer', 'near']);
    expect(result.freshness).toBe('fresh');
  });

  it('isolates provider failures', async () => {
    const ok = fakeProvider('ok', async () => ({
      providerId: 'ok',
      incidents: [
        incident({
          id: '1',
          latitude: 41.8781,
          longitude: -87.6298,
          occurredAt: '2026-11-07T10:00:00.000Z',
        }),
      ],
      newestRecordAt: '2026-11-07T10:00:00.000Z',
      fetchedAt: '2026-11-07T12:00:00.000Z',
      status: 'ok',
    }));
    const bad = fakeProvider('bad', async () => {
      throw new Error('boom');
    });

    const result = await getThreats({
      lat: 41.8781,
      lng: -87.6298,
      radiusMeters: 500,
      providers: [ok, bad],
      now: new Date('2026-11-07T12:00:00.000Z'),
    });

    expect(result.incidents).toHaveLength(1);
    expect(result.providerResults.find((r) => r.providerId === 'bad')?.status).toBe('error');
  });

  it('times out a hanging provider without failing the call', async () => {
    jest.useFakeTimers();

    const hanging = fakeProvider(
      'hang',
      () =>
        new Promise<ProviderResult>(() => {
          // never resolves
        }),
    );
    const ok = fakeProvider('ok', async () => ({
      providerId: 'ok',
      incidents: [],
      newestRecordAt: '2026-11-05T12:00:00.000Z',
      fetchedAt: '2026-11-07T12:00:00.000Z',
      status: 'empty',
    }));

    const promise = getThreats({
      lat: 41.8781,
      lng: -87.6298,
      radiusMeters: 500,
      providers: [hanging, ok],
      now: new Date('2026-11-07T12:00:00.000Z'),
      timeoutMs: PROVIDER_TIMEOUT_MS,
    });

    await jest.advanceTimersByTimeAsync(PROVIDER_TIMEOUT_MS + 10);
    const result = await promise;

    expect(result.providerResults.find((r) => r.providerId === 'hang')?.status).toBe('error');
    expect(result.providerResults.find((r) => r.providerId === 'ok')?.status).toBe('empty');
    expect(result.freshness).toBe('stale');

    jest.useRealTimers();
  });
});
