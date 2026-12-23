import bostonFixture from '@/features/threats/providers/__fixtures__/boston-ckan.sample.json';
import { BOSTON_CKAN_CONFIG } from '@/features/threats/providers/bostonConfig';
import {
  buildBostonCkanSqlUrl,
  createBostonProvider,
  mapBostonRow,
} from '@/features/threats/providers/bostonProvider';

describe('Boston CKAN provider', () => {
  it('maps recorded Analyze Boston sample rows', () => {
    const mapped = (bostonFixture as Record<string, unknown>[])
      .map((row) => mapBostonRow(BOSTON_CKAN_CONFIG, row))
      .filter(Boolean);

    expect(mapped.length).toBeGreaterThan(0);
    expect(mapped[0]?.source).toBe('boston-open-data');
    expect(mapped[0]?.id.startsWith('boston-open-data:')).toBe(true);
    expect(mapped[0]?.kind).toBe('official');
    expect(mapped[0]?.latitude).toBeCloseTo(42.35, 1);
    expect(mapped[0]?.longitude).toBeLessThan(0);
    expect(mapped[0]?.occurredAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('only activates inside the Boston bounding box', () => {
    const provider = createBostonProvider();
    expect(provider.supportsArea(42.3601, -71.0589)).toBe(true);
    expect(provider.supportsArea(41.8781, -87.6298)).toBe(false);
  });

  it('builds a CKAN datastore_search_sql URL with Lat/Long casts', () => {
    const url = buildBostonCkanSqlUrl(BOSTON_CKAN_CONFIG, {
      lat: 42.3601,
      lng: -71.0589,
      radiusMeters: 1609,
      since: new Date('2026-09-01T00:00:00.000Z'),
      limit: 50,
    });
    expect(url).toContain('data.boston.gov/api/3/action/datastore_search_sql');
    expect(url).toContain(encodeURIComponent(BOSTON_CKAN_CONFIG.resourceId));
    const sql = new URL(url).searchParams.get('sql') ?? '';
    expect(sql).toContain('CAST("Lat" AS float8)');
    expect(sql).toContain('OCCURRED_ON_DATE');
  });

  it('treats SHOOTING flag as severity 5', () => {
    const row = {
      ...(bostonFixture as Record<string, unknown>[])[0]!,
      OFFENSE_DESCRIPTION: 'ASSAULT - SIMPLE',
      SHOOTING: '1',
    };
    const mapped = mapBostonRow(BOSTON_CKAN_CONFIG, row);
    expect(mapped?.severity).toBe(5);
    expect(mapped?.category).toBe('violent');
  });

  it('fetches and maps via mocked CKAN response near City Hall', async () => {
    const records = bostonFixture as Record<string, unknown>[];
    const fetchImpl: typeof fetch = jest.fn(async () =>
      Response.json({ success: true, result: { records } }),
    ) as unknown as typeof fetch;

    const provider = createBostonProvider(BOSTON_CKAN_CONFIG, fetchImpl);
    const result = await provider.fetchIncidents({
      lat: 42.3601,
      lng: -71.0589,
      radiusMeters: 5000,
      since: new Date('2026-01-01T00:00:00.000Z'),
    });

    expect(result.status).toBe('ok');
    expect(result.providerId).toBe('boston-open-data');
    expect(result.incidents.length).toBeGreaterThan(0);
    expect(result.newestRecordAt).toMatch(/^2026-10-/);
    expect(fetchImpl).toHaveBeenCalled();
  });

  it('returns unsupported_area outside Boston', async () => {
    const provider = createBostonProvider();
    const result = await provider.fetchIncidents({
      lat: 34.05,
      lng: -118.24,
      radiusMeters: 1609,
      since: new Date('2026-01-01T00:00:00.000Z'),
    });
    expect(result.status).toBe('unsupported_area');
    expect(result.incidents).toEqual([]);
  });
});
