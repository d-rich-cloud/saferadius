import citizenFixture from '@/features/threats/providers/__fixtures__/citizen.sample.json';
import crimeometerFixture from '@/features/threats/providers/__fixtures__/crimeometer.sample.json';
import { mapCitizenIncident } from '@/features/threats/intel/mappers/citizenMapper';
import { mapCrimeometerIncident } from '@/features/threats/intel/mappers/crimeometerMapper';

describe('citizenMapper', () => {
  it('maps fixture with field map', () => {
    const row = citizenFixture.incidents[0]!;
    const mapped = mapCitizenIncident(
      row,
      undefined,
      {
        latitude: 40.758,
        longitude: -73.9855,
      },
      1609,
    );
    expect(mapped?.source).toBe('citizen');
    expect(mapped?.kind).toBe('realtime_intel');
    expect(mapped?.severity).toBe(4);
  });
});

describe('crimeometerMapper', () => {
  it('maps official Crimeometer fixture fields', () => {
    const row = crimeometerFixture.incidents[0]!;
    const mapped = mapCrimeometerIncident(row);
    expect(mapped?.id).toBe('crimeometer:13337116');
    expect(mapped?.kind).toBe('official');
    expect(mapped?.type).toBe('Motor Vehicle Theft');
  });
});
