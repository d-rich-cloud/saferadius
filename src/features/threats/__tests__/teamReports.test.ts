import {
  mapTeamReport,
  type TeamReportRow,
} from '@/features/threats/providers/teamReportsProvider';
import { dedupeIncidents, getThreats } from '@/features/threats/aggregate';
import type { ThreatIncident, ThreatProvider } from '@/types/threat';

describe('team reports mapping + aggregator isolation', () => {
  it('maps team report with low confidence and team kind', () => {
    const row: TeamReportRow = {
      id: 'r1',
      team_id: 't1',
      user_id: 'u1',
      category: 'suspicious',
      severity: 3,
      note: 'Person checking car doors',
      latitude: 41.8781,
      longitude: -87.6298,
      created_at: '2026-11-07T12:00:00.000Z',
      expires_at: '2026-11-07T18:00:00.000Z',
      resolved_at: null,
      profiles: { display_name: 'Alex' },
    };
    const mapped = mapTeamReport(row, 10);
    expect(mapped.source).toBe('team');
    expect(mapped.kind).toBe('team');
    expect(mapped.confidence).toBe('low');
    expect(mapped.description).toContain('Alex');
  });

  it('never dedupes team against official', () => {
    const team: ThreatIncident = {
      id: 'team:1',
      type: 'suspicious',
      category: 'disorder',
      severity: 3,
      description: 'team',
      latitude: 41.8781,
      longitude: -87.6298,
      occurredAt: '2026-11-07T12:00:00.000Z',
      source: 'team',
      confidence: 'low',
      kind: 'team',
    };
    const official: ThreatIncident = {
      ...team,
      id: 'official:1',
      source: 'socrata-chicago',
      confidence: 'high',
      kind: 'official',
      type: 'DISTURBANCE',
    };
    expect(dedupeIncidents([team, official])).toHaveLength(2);
  });

  it('counts kinds and keeps team separate in getThreats', async () => {
    const teamProvider: ThreatProvider = {
      id: 'team',
      name: 'Team',
      kind: 'team',
      supportsArea: () => true,
      fetchIncidents: async () => ({
        providerId: 'team',
        incidents: [
          {
            id: 'team:1',
            type: 'hazard',
            category: 'other',
            severity: 2,
            description: 'note',
            latitude: 41.8781,
            longitude: -87.6298,
            occurredAt: '2026-11-07T11:50:00.000Z',
            source: 'team',
            confidence: 'low',
            kind: 'team',
          },
        ],
        fetchedAt: '2026-11-07T12:00:00.000Z',
        status: 'ok',
        newestRecordAt: '2026-11-07T11:50:00.000Z',
      }),
    };
    const official: ThreatProvider = {
      id: 'socrata-chicago',
      name: 'Chicago',
      kind: 'official',
      supportsArea: () => true,
      fetchIncidents: async () => ({
        providerId: 'socrata-chicago',
        incidents: [
          {
            id: 'socrata-chicago:1',
            type: 'THEFT',
            category: 'property',
            severity: 2,
            description: 'THEFT',
            latitude: 41.87815,
            longitude: -87.62985,
            occurredAt: '2026-11-07T10:00:00.000Z',
            source: 'socrata-chicago',
            confidence: 'high',
            kind: 'official',
          },
        ],
        fetchedAt: '2026-11-07T12:00:00.000Z',
        status: 'ok',
        newestRecordAt: '2026-11-07T10:00:00.000Z',
      }),
    };

    const result = await getThreats({
      lat: 41.8781,
      lng: -87.6298,
      radiusMeters: 500,
      providers: [teamProvider, official],
      now: new Date('2026-11-07T12:00:00.000Z'),
    });

    expect(result.kindCounts.team).toBe(1);
    expect(result.kindCounts.official).toBe(1);
    expect(result.incidents).toHaveLength(2);
    expect(result.freshness).toBe('fresh');
  });
});
