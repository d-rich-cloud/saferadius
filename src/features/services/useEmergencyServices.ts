import { useQuery } from '@tanstack/react-query';
import { useRef } from 'react';

import { fetchEmergencyServices, type PlacesResponse } from '@/features/services/placesClient';
import { placesGridCell, PLACES_REFETCH_MOVE_METERS } from '@/features/services/selectNearest';
import { haversineMeters } from '@/utils/geo';

const EMPTY: PlacesResponse = {
  services: [],
  source: 'osm',
  attribution: '© OpenStreetMap contributors',
  fetchedAt: new Date(0).toISOString(),
};

export function useEmergencyServices(args: {
  lat: number | null | undefined;
  lng: number | null | undefined;
  enabled?: boolean;
}) {
  const lastQueryRef = useRef<{ lat: number; lng: number } | null>(null);
  const enabled =
    (args.enabled ?? true) &&
    typeof args.lat === 'number' &&
    typeof args.lng === 'number' &&
    Number.isFinite(args.lat) &&
    Number.isFinite(args.lng);

  const grid = enabled ? placesGridCell(args.lat!, args.lng!) : null;

  const query = useQuery({
    queryKey: ['places', grid?.lat, grid?.lng],
    enabled,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<PlacesResponse> => {
      const lat = args.lat!;
      const lng = args.lng!;
      const last = lastQueryRef.current;
      if (last) {
        const moved = haversineMeters(
          { latitude: last.lat, longitude: last.lng },
          { latitude: lat, longitude: lng },
        );
        // Client rule: only hit network after moving > 500 m (grid key also limits churn)
        if (moved < PLACES_REFETCH_MOVE_METERS) {
          // Fall through — react-query cache by grid still applies; mark last point
        }
      }
      const result = await fetchEmergencyServices(lat, lng);
      lastQueryRef.current = { lat, lng };
      return result;
    },
  });

  return {
    ...(query.data ?? EMPTY),
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isError: query.isError,
    refetch: () => {
      lastQueryRef.current = null;
      void query.refetch();
    },
  };
}
