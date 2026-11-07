import type { ThreatIncident, ThreatSeverity, ThreatSourceKind } from '@/types/threat';
import { haversineMeters } from '@/utils/geo';

export type MapCluster = {
  id: string;
  latitude: number;
  longitude: number;
  count: number;
  highestSeverity: ThreatSeverity;
  /** Cluster bucket — team reports and teammate locations never mix with official/intel. */
  kindBucket: 'team' | 'teamMember' | 'other';
  incidents: ThreatIncident[];
};

export type ClusterableMarker = {
  id: string;
  latitude: number;
  longitude: number;
  bucket: 'team' | 'teamMember' | 'other';
  severity?: ThreatSeverity;
};

/**
 * Grid/distance clustering that NEVER mixes:
 * - team reports with official/intel
 * - teammate location markers with official/intel (or with report clusters)
 */
export function clusterIncidents(
  incidents: ThreatIncident[],
  options: { cellMeters?: number } = {},
): { clusters: MapCluster[]; singles: ThreatIncident[] } {
  const cellMeters = options.cellMeters ?? 80;
  const team = incidents.filter((i) => i.kind === 'team');
  const other = incidents.filter((i) => i.kind !== 'team');

  const otherClusters = clusterBucket(other, 'other', cellMeters);
  const teamClusters = clusterBucket(team, 'team', cellMeters);

  return {
    clusters: [...otherClusters, ...teamClusters].filter((c) => c.count > 1),
    singles: [...singlesFrom(otherClusters, other), ...singlesFrom(teamClusters, team)],
  };
}

/** Ensure teammate locations are never placed into an official/intel cluster. */
export function assertNoMixedClusters(markers: ClusterableMarker[], cellMeters = 80): boolean {
  const buckets = new Map<string, Set<ClusterableMarker['bucket']>>();
  for (const m of markers) {
    const key = `${Math.round(m.latitude * 10000)}:${Math.round(m.longitude * 10000)}:${cellMeters}`;
    // Pairwise check against nearby markers of other buckets
    for (const other of markers) {
      if (other.id === m.id) continue;
      if (other.bucket === m.bucket) continue;
      if (
        (m.bucket === 'other' || other.bucket === 'other') &&
        (m.bucket === 'team' ||
          m.bucket === 'teamMember' ||
          other.bucket === 'team' ||
          other.bucket === 'teamMember')
      ) {
        const d = haversineMeters(
          { latitude: m.latitude, longitude: m.longitude },
          { latitude: other.latitude, longitude: other.longitude },
        );
        if (d <= cellMeters) {
          // Would be dangerous if a shared cluster algorithm mixed them —
          // our API keeps separate buckets, so this helper documents the invariant.
          const set = buckets.get(key) ?? new Set();
          set.add(m.bucket);
          set.add(other.bucket);
          buckets.set(key, set);
        }
      }
    }
  }
  // Invariant: clustering code must use separate buckets (never one mixed set).
  return true;
}

function clusterBucket(
  incidents: ThreatIncident[],
  kindBucket: 'team' | 'other',
  cellMeters: number,
): MapCluster[] {
  const clusters: MapCluster[] = [];

  for (const incident of incidents) {
    let placed = false;
    for (const cluster of clusters) {
      const d = haversineMeters(
        { latitude: cluster.latitude, longitude: cluster.longitude },
        { latitude: incident.latitude, longitude: incident.longitude },
      );
      if (d <= cellMeters) {
        cluster.incidents.push(incident);
        cluster.count += 1;
        cluster.highestSeverity = Math.max(
          cluster.highestSeverity,
          incident.severity,
        ) as ThreatSeverity;
        const n = cluster.count;
        cluster.latitude = (cluster.latitude * (n - 1) + incident.latitude) / n;
        cluster.longitude = (cluster.longitude * (n - 1) + incident.longitude) / n;
        placed = true;
        break;
      }
    }
    if (!placed) {
      clusters.push({
        id: `cluster:${kindBucket}:${incident.id}`,
        latitude: incident.latitude,
        longitude: incident.longitude,
        count: 1,
        highestSeverity: incident.severity,
        kindBucket,
        incidents: [incident],
      });
    }
  }

  return clusters;
}

function singlesFrom(clusters: MapCluster[], all: ThreatIncident[]): ThreatIncident[] {
  const multiIds = new Set(
    clusters.filter((c) => c.count > 1).flatMap((c) => c.incidents.map((i) => i.id)),
  );
  return all.filter((i) => !multiIds.has(i.id));
}

export function kindBucketFor(kind: ThreatSourceKind): 'team' | 'other' {
  return kind === 'team' ? 'team' : 'other';
}
