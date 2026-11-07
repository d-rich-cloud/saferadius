import { clusterIncidents } from '@/features/map/clusterIncidents';
import type { ThreatIncident } from '@/types/threat';

function makeIncident(
  partial: Partial<ThreatIncident> & Pick<ThreatIncident, 'id' | 'kind' | 'latitude' | 'longitude'>,
): ThreatIncident {
  return {
    type: 'test',
    category: 'other',
    severity: 3,
    description: 'test',
    occurredAt: new Date().toISOString(),
    source: 'test',
    confidence: 'medium',
    ...partial,
  };
}

describe('clusterIncidents', () => {
  it('never mixes team reports with official/intel in the same cluster', () => {
    const incidents: ThreatIncident[] = [
      makeIncident({
        id: 'o1',
        kind: 'official',
        latitude: 41.88,
        longitude: -87.63,
        severity: 4,
      }),
      makeIncident({
        id: 'i1',
        kind: 'realtime_intel',
        latitude: 41.8801,
        longitude: -87.6301,
        severity: 5,
      }),
      makeIncident({
        id: 't1',
        kind: 'team',
        latitude: 41.88005,
        longitude: -87.63005,
        severity: 2,
      }),
      makeIncident({
        id: 't2',
        kind: 'team',
        latitude: 41.88008,
        longitude: -87.63008,
        severity: 3,
      }),
    ];

    const { clusters } = clusterIncidents(incidents, { cellMeters: 100 });

    for (const cluster of clusters) {
      const kinds = new Set(cluster.incidents.map((i) => i.kind));
      if (cluster.kindBucket === 'team') {
        expect([...kinds].every((k) => k === 'team')).toBe(true);
      } else {
        expect(kinds.has('team')).toBe(false);
      }
    }

    const otherCluster = clusters.find((c) => c.kindBucket === 'other');
    const teamCluster = clusters.find((c) => c.kindBucket === 'team');
    expect(otherCluster?.count).toBeGreaterThanOrEqual(2);
    expect(otherCluster?.highestSeverity).toBe(5);
    expect(teamCluster?.count).toBeGreaterThanOrEqual(2);
  });

  it('leaves distant markers as singles', () => {
    const incidents = [
      makeIncident({ id: 'a', kind: 'official', latitude: 41.88, longitude: -87.63 }),
      makeIncident({ id: 'b', kind: 'official', latitude: 41.9, longitude: -87.7 }),
    ];
    const { clusters, singles } = clusterIncidents(incidents, { cellMeters: 50 });
    expect(clusters).toHaveLength(0);
    expect(singles).toHaveLength(2);
  });
});
