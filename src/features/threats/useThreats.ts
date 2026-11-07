import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { getThreats } from '@/features/threats/aggregate';
import { readThreatCache, roundCoord, writeThreatCache } from '@/features/threats/threatCache';
import { useIntelSourcesStore } from '@/store/intelSourcesStore';
import { useTeamStore } from '@/store/teamStore';
import type { ThreatQueryResult } from '@/types/threat';

export type UseThreatsArgs = {
  lat: number | null | undefined;
  lng: number | null | undefined;
  radiusMeters: number;
  enabled?: boolean;
};

export type UseThreatsResult = ThreatQueryResult & {
  isLoading: boolean;
  isError: boolean;
  isFetching: boolean;
  refetch: () => void;
};

const EMPTY: ThreatQueryResult = {
  incidents: [],
  providerResults: [],
  fetchedAt: new Date(0).toISOString(),
  freshness: 'none',
  kindCounts: { official: 0, realtime_intel: 0, team: 0 },
  sourceFreshness: [],
};

export function useThreats(args: UseThreatsArgs): UseThreatsResult {
  const teamId = useTeamStore((s) => s.activeTeamId);
  const markSuccess = useIntelSourcesStore((s) => s.markSuccess);
  const [appState, setAppState] = useState<AppStateStatus>(() => {
    const current = AppState.currentState;
    return current === 'active' || current === 'background' || current === 'inactive'
      ? current
      : 'active';
  });
  const enabled =
    (args.enabled ?? true) &&
    typeof args.lat === 'number' &&
    typeof args.lng === 'number' &&
    Number.isFinite(args.lat) &&
    Number.isFinite(args.lng);

  const roundedLat = enabled ? roundCoord(args.lat!) : null;
  const roundedLng = enabled ? roundCoord(args.lng!) : null;

  useEffect(() => {
    const sub = AppState.addEventListener('change', setAppState);
    return () => sub.remove();
  }, []);

  const query = useQuery({
    queryKey: ['threats', roundedLat, roundedLng, args.radiusMeters, teamId],
    enabled,
    staleTime: 60_000,
    refetchInterval: appState === 'active' ? 120_000 : false,
    refetchIntervalInBackground: false,
    queryFn: async (): Promise<ThreatQueryResult> => {
      try {
        const result = await getThreats({
          lat: args.lat!,
          lng: args.lng!,
          radiusMeters: args.radiusMeters,
          teamId,
        });
        for (const provider of result.providerResults) {
          if (provider.status === 'ok' || provider.status === 'empty') {
            markSuccess(provider.providerId as never, provider.fetchedAt);
          }
        }
        await writeThreatCache(args.lat!, args.lng!, args.radiusMeters, result);
        return result;
      } catch (error) {
        const cached = await readThreatCache(args.lat!, args.lng!, args.radiusMeters);
        if (cached) {
          return {
            ...EMPTY,
            ...cached,
            kindCounts: cached.kindCounts ?? EMPTY.kindCounts,
            sourceFreshness: cached.sourceFreshness ?? [],
            isOfflineCache: true,
          };
        }
        throw error;
      }
    },
  });

  const data = query.data ?? EMPTY;

  return {
    ...data,
    kindCounts: data.kindCounts ?? EMPTY.kindCounts,
    sourceFreshness: data.sourceFreshness ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    isFetching: query.isFetching,
    refetch: () => {
      void query.refetch();
    },
  };
}

export function threatQueryKey(
  lat: number,
  lng: number,
  radiusMeters: number,
): readonly [string, number, number, number] {
  return ['threats', roundCoord(lat), roundCoord(lng), radiusMeters] as const;
}
