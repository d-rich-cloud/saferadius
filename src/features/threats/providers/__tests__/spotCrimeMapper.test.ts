import spotCrimeFixture from '@/features/threats/providers/__fixtures__/spotcrime-crimes.sample.json';
import {
  mapSpotCrimeCrime,
  parseSpotCrimeDate,
} from '@/features/threats/intel/mappers/spotCrimeMapper';

describe('SpotCrime mappers', () => {
  it('parses documented local date strings', () => {
    expect(parseSpotCrimeDate('06/02/26 09:17 PM')).toBe('2026-06-02T21:17:00.000Z');
    expect(parseSpotCrimeDate('06/02/26 12:05 AM')).toBe('2026-06-02T00:05:00.000Z');
  });

  it('maps fixture crimes from docs sample shape', () => {
    const mapped = spotCrimeFixture.crimes.map((c) => mapSpotCrimeCrime(c)).filter(Boolean);
    expect(mapped).toHaveLength(2);
    expect(mapped[0]?.source).toBe('spotcrime');
    expect(mapped[0]?.kind).toBe('official');
    expect(mapped[0]?.id).toBe('spotcrime:285636408');
  });
});
