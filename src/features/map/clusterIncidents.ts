import type { ThreatIncident, ThreatSeverity, ThreatSourceKind } from '@/types/threat';
import { haversineMeters } from '@/utils/geo';

export type MapCluster = {
  id: string;
  latitude: number;
  longitude: number;
  count: number;
  highestSeverity: ThreatSeverity;
  /** Cluster bucket kind — team never shares a cluster with other kinds. */
  kindBucket: 'team' | 'other';
  incidents: ThreatIncident[];
};

/**
 * Grid/distance clustering that NEVER mixes team reports with official/intel.
 * Team reports stay as individual markers or team-only clusters.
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
