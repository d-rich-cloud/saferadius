import chicagoFixture from '@/features/threats/providers/__fixtures__/chicago-ijzp-q8t2.sample.json';
import laFixture from '@/features/threats/providers/__fixtures__/la-k7nn-b2ep.sample.json';
import nycFixture from '@/features/threats/providers/__fixtures__/nyc-5uac-w243.sample.json';
import { SOCRATA_CITY_CONFIGS } from '@/features/threats/providers/socrataConfig';
import { mapSocrataRow } from '@/features/threats/providers/socrataProvider';

const chicago = SOCRATA_CITY_CONFIGS.find((c) => c.id === 'socrata-chicago')!;
const nyc = SOCRATA_CITY_CONFIGS.find((c) => c.id === 'socrata-nyc')!;
const la = SOCRATA_CITY_CONFIGS.find((c) => c.id === 'socrata-la')!;

describe('mapSocrataRow fixtures', () => {
  it('maps Chicago Crimes sample rows', () => {
    const mapped = (chicagoFixture as Record<string, unknown>[])
      .map((row) => mapSocrataRow(chicago, row))
      .filter(Boolean);

    expect(mapped.length).toBeGreaterThan(0);
    expect(mapped[0]?.source).toBe('socrata-chicago');
    expect(mapped[0]?.id.startsWith('socrata-chicago:')).toBe(true);
    expect(mapped[0]?.latitude).toEqual(expect.any(Number));
    expect(mapped[0]?.occurredAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('maps NYC NYPD complaint sample rows', () => {
    const mapped = (nycFixture as Record<string, unknown>[])
      .map((row) => mapSocrataRow(nyc, row))
      .filter(Boolean);

    expect(mapped.length).toBeGreaterThan(0);
    expect(mapped[0]?.source).toBe('socrata-nyc');
    expect(mapped[0]?.type.length).toBeGreaterThan(0);
  });

  it('maps LA NIBRS sample rows', () => {
    const mapped = (laFixture as Record<string, unknown>[])
      .map((row) => mapSocrataRow(la, row))
      .filter(Boolean);

    expect(mapped.length).toBeGreaterThan(0);
    expect(mapped[0]?.source).toBe('socrata-la');
    expect(mapped[0]?.id.startsWith('socrata-la:')).toBe(true);
  });
});
