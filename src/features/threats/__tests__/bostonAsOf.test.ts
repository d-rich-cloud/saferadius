import { bostonIncidentAsOfNote, bostonMapDataAsOfNote } from '@/features/threats/bostonAsOf';

describe('boston as-of notes', () => {
  it('formats the newest Boston geocoded date', () => {
    expect(
      bostonMapDataAsOfNote(
        [
          { source: 'boston-open-data', occurredAt: '2026-10-20T12:00:00.000Z' },
          { source: 'boston-open-data', occurredAt: '2026-10-28T08:00:00.000Z' },
          { source: 'socrata-chicago', occurredAt: '2026-12-20T00:00:00.000Z' },
        ],
        [],
      ),
    ).toBe('Boston map data as of Oct 28, 2026');
  });

  it('uses Boston source freshness when the list has no Boston rows', () => {
    expect(
      bostonMapDataAsOfNote(
        [{ source: 'team', occurredAt: '2026-12-23T00:00:00.000Z' }],
        [{ providerId: 'boston-open-data', newestRecordAt: '2026-10-28T00:00:00.000Z' }],
      ),
    ).toBe('Boston map data as of Oct 28, 2026');
  });

  it('returns null when Boston data is not present', () => {
    expect(
      bostonMapDataAsOfNote(
        [{ source: 'socrata-nyc', occurredAt: '2026-12-01T00:00:00.000Z' }],
        [{ providerId: 'socrata-nyc', newestRecordAt: '2026-12-01T00:00:00.000Z' }],
      ),
    ).toBeNull();
  });

  it('notes the date on a Boston incident card', () => {
    expect(
      bostonIncidentAsOfNote({
        source: 'boston-open-data',
        occurredAt: '2026-10-28T15:30:00.000Z',
      }),
    ).toBe('Boston map data as of Oct 28, 2026');
    expect(
      bostonIncidentAsOfNote({
        source: 'team',
        occurredAt: '2026-10-28T15:30:00.000Z',
      }),
    ).toBeNull();
  });
});
