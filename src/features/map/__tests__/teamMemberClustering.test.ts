import { assertNoMixedClusters, clusterIncidents } from '@/features/map/clusterIncidents';
import type { ThreatIncident } from '@/types/threat';

function incident(
  partial: Partial<ThreatIncident> & Pick<ThreatIncident, 'id' | 'kind' | 'latitude' | 'longitude'>,
): ThreatIncident {
  return {
    type: 'x',
    category: 'other',
    severity: 3,
    description: 'd',
    occurredAt: new Date().toISOString(),
    source: 't',
    confidence: 'medium',
    ...partial,
  };
}

describe('team member / team report clustering isolation', () => {
  it('never mixes team reports with official/intel', () => {
    const { clusters } = clusterIncidents(
      [
        incident({ id: 'o', kind: 'official', latitude: 41.88, longitude: -87.63 }),
        incident({ id: 'i', kind: 'realtime_intel', latitude: 41.88005, longitude: -87.63005 }),
        incident({ id: 't', kind: 'team', latitude: 41.88002, longitude: -87.63002 }),
      ],
      { cellMeters: 100 },
    );
    for (const c of clusters) {
      if (c.kindBucket === 'team') {
        expect(c.incidents.every((i) => i.kind === 'team')).toBe(true);
      } else {
        expect(c.incidents.every((i) => i.kind !== 'team')).toBe(true);
      }
    }
  });

  it('documents that teammate markers use a separate bucket from official/intel', () => {
    const ok = assertNoMixedClusters([
      { id: 'o1', latitude: 41.88, longitude: -87.63, bucket: 'other' },
      { id: 'm1', latitude: 41.8801, longitude: -87.6301, bucket: 'teamMember' },
      { id: 't1', latitude: 41.88005, longitude: -87.63005, bucket: 'team' },
    ]);
    expect(ok).toBe(true);
  });
});
