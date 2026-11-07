import { resolveProvidersForQuery } from '@/features/threats/providers/registry';
import { SOURCE_CATALOG } from '@/features/threats/sourceCatalog';
import type {
  KindCounts,
  ProviderResult,
  SourceFreshnessRow,
  ThreatFreshness,
  ThreatIncident,
  ThreatProvider,
  ThreatQueryResult,
  ThreatSourceKind,
} from '@/types/threat';
import { haversineMeters } from '@/utils/geo';
import { hoursSince, toIso } from '@/utils/time';

export const DEFAULT_THREAT_LOOKBACK_DAYS = 7;
export const REALTIME_LOOKBACK_HOURS = 24;
export const PROVIDER_TIMEOUT_MS = 8_000;
export const DEDUPE_DISTANCE_METERS = 50;
export const DEDUPE_TIME_WINDOW_MS = 30 * 60_000;
export const INTEL_DEDUPE_DISTANCE_METERS = 100;
export const INTEL_DEDUPE_TIME_WINDOW_MS = 15 * 60_000;

const CONFIDENCE_RANK: Record<ThreatIncident['confidence'], number> = {
  high: 3,
  medium: 2,
  low: 1,
};

export type GetThreatsArgs = {
  lat: number;
  lng: number;
  radiusMeters: number;
  since?: Date;
  providers?: ThreatProvider[];
  now?: Date;
  timeoutMs?: number;
  teamId?: string | null;
};

export async function getThreats(args: GetThreatsArgs): Promise<ThreatQueryResult> {
  const now = args.now ?? new Date();
  const fetchedAt = toIso(now);
  const officialSince =
    args.since ?? new Date(now.getTime() - DEFAULT_THREAT_LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
  const realtimeSince = new Date(now.getTime() - REALTIME_LOOKBACK_HOURS * 60 * 60 * 1000);
  const timeoutMs = args.timeoutMs ?? PROVIDER_TIMEOUT_MS;

  const providers =
    args.providers ??
    resolveProvidersForQuery(args.lat, args.lng, {
      isDev: typeof __DEV__ !== 'undefined' ? __DEV__ : false,
      teamId: args.teamId,
    });

  if (providers.length === 0) {
    return emptyResult(fetchedAt);
  }

  const settled = await Promise.allSettled(
    providers.map((provider) => {
      const since =
        provider.kind === 'official' && provider.id !== 'mock' ? officialSince : realtimeSince;
      // Mock uses synthetic last-48h data; keep official since for consistency with tests
      const sinceForProvider = provider.id === 'mock' ? officialSince : since;
      return withTimeout(
        provider.fetchIncidents({
          lat: args.lat,
          lng: args.lng,
          radiusMeters: args.radiusMeters,
          since: sinceForProvider,
        }),
        timeoutMs,
        provider.id,
      );
    }),
  );

  const providerResults: ProviderResult[] = settled.map((result, index) => {
    const provider = providers[index]!;
    if (result.status === 'fulfilled') {
      return withKindDefaults(result.value, provider.kind);
    }
    return {
      providerId: provider.id,
      incidents: [],
      fetchedAt,
      status: 'error',
      error: result.reason instanceof Error ? result.reason.message : String(result.reason),
    };
  });

  const origin = { latitude: args.lat, longitude: args.lng };
  const withinRadius: ThreatIncident[] = [];

  for (const result of providerResults) {
    for (const incident of result.incidents) {
      const distanceMeters = haversineMeters(origin, {
        latitude: incident.latitude,
        longitude: incident.longitude,
      });
      if (distanceMeters <= args.radiusMeters) {
        withinRadius.push({
          ...incident,
          kind: incident.kind ?? kindForSource(incident.source),
          distanceMeters,
        });
      }
    }
  }

  const deduped = dedupeIncidents(withinRadius);
  deduped.sort((a, b) => (a.occurredAt < b.occurredAt ? 1 : a.occurredAt > b.occurredAt ? -1 : 0));

  const newestIncidentAt =
    deduped.length > 0
      ? deduped.reduce(
          (newest, item) => (item.occurredAt > newest ? item.occurredAt : newest),
          deduped[0]!.occurredAt,
        )
      : undefined;

  const freshness = computeFreshness({
    incidents: deduped,
    providerResults,
    newestIncidentAt,
    now,
  });

  return {
    incidents: deduped,
    providerResults,
    newestIncidentAt,
    fetchedAt,
    freshness,
    kindCounts: countByKind(deduped),
    sourceFreshness: buildSourceFreshness(providerResults),
  };
}

export function dedupeIncidents(incidents: ThreatIncident[]): ThreatIncident[] {
  const kept: ThreatIncident[] = [];

  for (const candidate of incidents) {
    const duplicateIndex = kept.findIndex((existing) => isDuplicate(existing, candidate));
    if (duplicateIndex === -1) {
      kept.push(candidate);
      continue;
    }

    const existing = kept[duplicateIndex]!;
    const preferCandidate =
      CONFIDENCE_RANK[candidate.confidence] > CONFIDENCE_RANK[existing.confidence];
    const winner = preferCandidate ? candidate : existing;
    const loser = preferCandidate ? existing : candidate;

    kept[duplicateIndex] = {
      ...winner,
      sourceUrl: winner.sourceUrl ?? loser.sourceUrl,
      description:
        winner.description.length >= loser.description.length
          ? winner.description
          : loser.description,
    };
  }

  return kept;
}

export function computeFreshness(args: {
  incidents: ThreatIncident[];
  providerResults: ProviderResult[];
  newestIncidentAt?: string;
  now: Date;
}): ThreatFreshness {
  const realResults = args.providerResults.filter((result) => result.providerId !== 'mock');
  const mockResults = args.providerResults.filter((result) => result.providerId === 'mock');

  const realCovered = realResults.some(
    (result) => result.status === 'ok' || result.status === 'empty' || result.status === 'error',
  );

  const onlyMockUsed =
    mockResults.length > 0 &&
    !realCovered &&
    (args.incidents.length === 0 || args.incidents.every((incident) => incident.source === 'mock'));

  if (onlyMockUsed) return 'mock';

  if (
    args.incidents.length > 0 &&
    args.incidents.every((incident) => incident.source === 'mock') &&
    !realResults.some((result) => (result.incidents?.length ?? 0) > 0)
  ) {
    return 'mock';
  }

  if (!realCovered && args.incidents.length === 0) return 'none';

  const reference =
    args.newestIncidentAt ??
    newestProviderRecord(realResults.length > 0 ? realResults : args.providerResults);

  if (!reference) return realCovered ? 'stale' : 'none';

  const ageHours = hoursSince(reference, args.now);
  if (ageHours === null) return 'stale';
  if (ageHours < 6) return 'fresh';
  if (ageHours <= 24) return 'delayed';
  return 'stale';
}

function isDuplicate(a: ThreatIncident, b: ThreatIncident): boolean {
  // Never dedupe across kinds (team stays separate; official ≠ realtime).
  if (a.kind !== b.kind) return false;
  // Team reports are never merged.
  if (a.kind === 'team' || b.kind === 'team') return false;

  if (a.category !== b.category) return false;

  const distance = haversineMeters(
    { latitude: a.latitude, longitude: a.longitude },
    { latitude: b.latitude, longitude: b.longitude },
  );
  const timeDelta = Math.abs(Date.parse(a.occurredAt) - Date.parse(b.occurredAt));

  if (a.kind === 'official') {
    return distance <= DEDUPE_DISTANCE_METERS && timeDelta <= DEDUPE_TIME_WINDOW_MS;
  }

  // realtime_intel: Dataminr ↔ Citizen only (same kind)
  return distance <= INTEL_DEDUPE_DISTANCE_METERS && timeDelta <= INTEL_DEDUPE_TIME_WINDOW_MS;
}

function newestProviderRecord(results: ProviderResult[]): string | undefined {
  let newest: string | undefined;
  for (const result of results) {
    if (!result.newestRecordAt) continue;
    if (!newest || result.newestRecordAt > newest) newest = result.newestRecordAt;
  }
  return newest;
}

function countByKind(incidents: ThreatIncident[]): KindCounts {
  const counts: KindCounts = { official: 0, realtime_intel: 0, team: 0 };
  for (const incident of incidents) {
    counts[incident.kind] += 1;
  }
  return counts;
}

function buildSourceFreshness(results: ProviderResult[]): SourceFreshnessRow[] {
  return results.map((result) => {
    const meta = SOURCE_CATALOG.find((entry) => entry.id === result.providerId);
    return {
      providerId: result.providerId,
      displayName: meta?.displayName ?? result.providerId,
      kind: meta?.kind ?? kindForSource(result.providerId),
      newestRecordAt: result.newestRecordAt,
      status: result.status,
      error: result.error,
    };
  });
}

function kindForSource(source: string): ThreatSourceKind {
  if (source === 'team') return 'team';
  if (source === 'dataminr' || source === 'citizen') return 'realtime_intel';
  return 'official';
}

function withKindDefaults(result: ProviderResult, fallback: ThreatSourceKind): ProviderResult {
  return {
    ...result,
    incidents: result.incidents.map((incident) => ({
      ...incident,
      kind: incident.kind ?? fallback,
    })),
  };
}

function emptyResult(fetchedAt: string): ThreatQueryResult {
  return {
    incidents: [],
    providerResults: [],
    fetchedAt,
    freshness: 'none',
    kindCounts: { official: 0, realtime_intel: 0, team: 0 },
    sourceFreshness: [],
  };
}

async function withTimeout(
  promise: Promise<ProviderResult>,
  timeoutMs: number,
  providerId: string,
): Promise<ProviderResult> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<ProviderResult>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`Provider ${providerId} timed out after ${timeoutMs}ms`));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
