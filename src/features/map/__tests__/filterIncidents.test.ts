import { filterAndSortIncidents, resolveEmptyState } from '@/features/map/filterIncidents';
import type { ThreatIncident, ThreatQueryResult } from '@/types/threat';

function incident(
  partial: Partial<ThreatIncident> & Pick<ThreatIncident, 'id' | 'kind'>,
): ThreatIncident {
  return {
    type: 'Robbery',
    category: 'violent',
    severity: 3,
    description: 'desc',
    latitude: 41.88,
    longitude: -87.63,
    occurredAt: new Date().toISOString(),
    source: 'test',
    confidence: 'high',
    distanceMeters: 100,
    ...partial,
  };
}

const filtersBase = {
  sortMode: 'recency' as const,
  kinds: ['official', 'realtime_intel', 'team'] as const,
  categories: ['violent', 'property', 'disorder', 'other'] as const,
  timeWindowHours: null,
  minSeverity: 1 as const,
};

describe('filterAndSortIncidents', () => {
  const now = new Date('2026-11-07T12:00:00Z');

  it('filters by kind alone', () => {
    const list = [incident({ id: '1', kind: 'official' }), incident({ id: '2', kind: 'team' })];
    const out = filterAndSortIncidents(
      list,
      { ...filtersBase, kinds: ['team'], categories: [...filtersBase.categories] },
      now,
    );
    expect(out.map((i) => i.id)).toEqual(['2']);
  });

  it('filters by category and severity combined', () => {
    const list = [
      incident({ id: '1', kind: 'official', category: 'violent', severity: 5 }),
      incident({ id: '2', kind: 'official', category: 'property', severity: 5 }),
      incident({ id: '3', kind: 'official', category: 'violent', severity: 2 }),
    ];
    const out = filterAndSortIncidents(
      list,
      {
        ...filtersBase,
        kinds: [...filtersBase.kinds],
        categories: ['violent'],
        minSeverity: 4,
      },
      now,
    );
    expect(out.map((i) => i.id)).toEqual(['1']);
  });

  it('applies time window override', () => {
    const list = [
      incident({
        id: 'old',
        kind: 'official',
        occurredAt: '2026-11-01T12:00:00Z',
      }),
      incident({
        id: 'new',
        kind: 'official',
        occurredAt: '2026-11-07T10:00:00Z',
      }),
    ];
    const out = filterAndSortIncidents(
      list,
      {
        ...filtersBase,
        kinds: [...filtersBase.kinds],
        categories: [...filtersBase.categories],
        timeWindowHours: 6,
      },
      now,
    );
    expect(out.map((i) => i.id)).toEqual(['new']);
  });

  it('sorts by distance', () => {
    const list = [
      incident({ id: 'far', kind: 'official', distanceMeters: 500 }),
      incident({ id: 'near', kind: 'official', distanceMeters: 50 }),
    ];
    const out = filterAndSortIncidents(
      list,
      {
        ...filtersBase,
        kinds: [...filtersBase.kinds],
        categories: [...filtersBase.categories],
        sortMode: 'distance',
      },
      now,
    );
    expect(out.map((i) => i.id)).toEqual(['near', 'far']);
  });
});

describe('resolveEmptyState', () => {
  const baseResult: Pick<ThreatQueryResult, 'freshness' | 'sourceFreshness' | 'providerResults'> = {
    freshness: 'fresh',
    sourceFreshness: [],
    providerResults: [
      {
        providerId: 'mock',
        incidents: [],
        fetchedAt: new Date().toISOString(),
        status: 'empty',
      },
    ],
  };

  it('returns fresh_empty when data is fresh and list empty', () => {
    const state = resolveEmptyState(baseResult, 0);
    expect(state?.kind).toBe('fresh_empty');
  });

  it('returns stale_empty with age when stale', () => {
    const state = resolveEmptyState(
      {
        freshness: 'stale',
        sourceFreshness: [
          {
            providerId: 'socrata-chicago',
            displayName: 'Chicago',
            kind: 'official',
            newestRecordAt: '2026-10-30T00:00:00Z',
            status: 'ok',
          },
        ],
        providerResults: baseResult.providerResults,
      },
      0,
    );
    expect(state?.kind).toBe('stale_empty');
    expect(state?.title).toMatch(/days old/);
  });

  it('returns no_coverage when none', () => {
    const state = resolveEmptyState(
      {
        freshness: 'none',
        sourceFreshness: [],
        providerResults: [
          {
            providerId: 'x',
            incidents: [],
            fetchedAt: new Date().toISOString(),
            status: 'unsupported_area',
          },
        ],
      },
      0,
    );
    expect(state?.kind).toBe('no_coverage');
  });

  it('returns mock_empty for mock freshness', () => {
    const state = resolveEmptyState({ ...baseResult, freshness: 'mock' }, 0);
    expect(state?.kind).toBe('mock_empty');
  });

  it('returns null when there are filtered incidents', () => {
    expect(resolveEmptyState(baseResult, 3)).toBeNull();
  });
});
