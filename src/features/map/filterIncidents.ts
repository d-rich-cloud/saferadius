import type { MapFilterState, TimeWindowHours } from '@/store/mapFilterStore';
import type {
  KindCounts,
  ThreatFreshness,
  ThreatIncident,
  ThreatQueryResult,
  ThreatSourceKind,
} from '@/types/threat';

export type EmptyStateKind = 'fresh_empty' | 'stale_empty' | 'no_coverage' | 'mock_empty';

export type EmptyState = {
  kind: EmptyStateKind;
  title: string;
  suggestion: string;
  newestOfficialDaysOld?: number;
};

const KIND_DEFAULT_HOURS: Record<ThreatSourceKind, number> = {
  official: 168, // 7d
  realtime_intel: 24,
  team: 24,
};

export function filterAndSortIncidents(
  incidents: ThreatIncident[],
  filters: Pick<
    MapFilterState,
    'sortMode' | 'kinds' | 'categories' | 'timeWindowHours' | 'minSeverity'
  >,
  now: Date = new Date(),
): ThreatIncident[] {
  const nowMs = now.getTime();
  const filtered = incidents.filter((incident) => {
    if (!filters.kinds.includes(incident.kind)) return false;
    if (!filters.categories.includes(incident.category)) return false;
    if (incident.severity < filters.minSeverity) return false;

    const windowHours = filters.timeWindowHours ?? KIND_DEFAULT_HOURS[incident.kind];
    const cutoff = nowMs - windowHours * 60 * 60 * 1000;
    const occurred = Date.parse(incident.occurredAt);
    if (Number.isNaN(occurred) || occurred < cutoff) return false;
    return true;
  });

  const sorted = [...filtered];
  if (filters.sortMode === 'distance') {
    sorted.sort((a, b) => (a.distanceMeters ?? Infinity) - (b.distanceMeters ?? Infinity));
  } else {
    sorted.sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
  }
  return sorted;
}

export function countByKind(incidents: ThreatIncident[]): KindCounts {
  return {
    official: incidents.filter((i) => i.kind === 'official').length,
    realtime_intel: incidents.filter((i) => i.kind === 'realtime_intel').length,
    team: incidents.filter((i) => i.kind === 'team').length,
  };
}

export function resolveEmptyState(
  result: Pick<ThreatQueryResult, 'freshness' | 'sourceFreshness' | 'providerResults'>,
  filteredCount: number,
): EmptyState | null {
  if (filteredCount > 0) return null;

  if (result.freshness === 'mock') {
    return {
      kind: 'mock_empty',
      title: 'No demo incidents in this radius for the selected filters',
      suggestion: 'Widen the radius or time window, or adjust filters.',
    };
  }

  const anyCoverage = result.providerResults.some((p) => p.status === 'ok' || p.status === 'empty');
  const noneCoverage =
    result.providerResults.length === 0 ||
    result.providerResults.every((p) => p.status === 'unsupported_area' || p.status === 'error');

  if (noneCoverage || result.freshness === 'none') {
    return {
      kind: 'no_coverage',
      title: 'No sources cover this area',
      suggestion: 'Enable more sources in Settings → Intel Sources, or move to a covered city.',
    };
  }

  if (result.freshness === 'stale' || result.freshness === 'delayed') {
    const official = result.sourceFreshness.find((s) => s.kind === 'official');
    let newestOfficialDaysOld: number | undefined;
    if (official?.newestRecordAt) {
      newestOfficialDaysOld = Math.floor(
        (Date.now() - Date.parse(official.newestRecordAt)) / (24 * 60 * 60 * 1000),
      );
    }
    return {
      kind: 'stale_empty',
      title:
        newestOfficialDaysOld != null
          ? `No recent data available for this area. Newest official record is ${newestOfficialDaysOld} days old`
          : 'No recent data available for this area',
      suggestion: 'Widen the time window, enable real-time intel, or widen the radius.',
      newestOfficialDaysOld,
    };
  }

  if (!anyCoverage) {
    return {
      kind: 'no_coverage',
      title: 'No sources cover this area',
      suggestion: 'Enable more sources in Settings → Intel Sources.',
    };
  }

  return {
    kind: 'fresh_empty',
    title: 'No incidents in this radius in the selected time window',
    suggestion: 'Widen the radius or time window, or enable more sources in Settings.',
  };
}

export function freshnessPillColor(freshness: ThreatFreshness): 'green' | 'amber' | 'red' | 'grey' {
  switch (freshness) {
    case 'fresh':
      return 'green';
    case 'delayed':
      return 'amber';
    case 'stale':
      return 'red';
    case 'mock':
    case 'none':
    default:
      return 'grey';
  }
}

export function windowLabel(hours: TimeWindowHours | null): string {
  if (hours == null) return 'Default';
  if (hours < 24) return `${hours}h`;
  return `${hours / 24}d`;
}
