import * as Location from 'expo-location';
import { useEffect, useRef } from 'react';

import { clearMyLocation, upsertMyLocation } from '@/features/locationSharing/api';
import {
  shouldSendLocationUpdate,
  sharingUntilFromDuration,
  type ThrottleState,
} from '@/features/locationSharing/throttle';
import { teamToClearOnSwitch } from '@/features/locationSharing/teamSwitch';
import { haversineMeters } from '@/utils/geo';
import { useLocationSharingStore } from '@/store/locationSharingStore';
import { useTeamStore } from '@/store/teamStore';

/**
 * Foreground-only live location sharing for the active team.
 * Off by default; caller must set sharing via the store after the explainer + permission.
 */
export function useLiveLocationSharing() {
  const sharing = useLocationSharingStore((s) => s.sharing);
  const duration = useLocationSharingStore((s) => s.duration);
  const sharingUntil = useLocationSharingStore((s) => s.sharingUntil);
  const stop = useLocationSharingStore((s) => s.stop);
  const setSharing = useLocationSharingStore((s) => s.setSharing);
  const teamId = useTeamStore((s) => s.activeTeamId);
  const storeTeamId = useLocationSharingStore((s) => s.teamId);
  const throttle = useRef<ThrottleState>({
    lastSentAt: null,
    lastLat: null,
    lastLng: null,
  });

  // Stop when active team changes
  useEffect(() => {
    const previousTeamId = teamToClearOnSwitch(sharing, storeTeamId, teamId);
    if (!previousTeamId) return;
    void clearMyLocation(previousTeamId).finally(() => stop());
  }, [teamId, storeTeamId, sharing, stop]);

  // Expiry check
  useEffect(() => {
    if (!sharing || !sharingUntil) return;
    const ms = Date.parse(sharingUntil) - Date.now();
    if (ms <= 0) {
      if (storeTeamId) void clearMyLocation(storeTeamId);
      stop();
      return;
    }
    const t = setTimeout(() => {
      if (storeTeamId) void clearMyLocation(storeTeamId);
      stop();
    }, ms);
    return () => clearTimeout(t);
  }, [sharing, sharingUntil, storeTeamId, stop]);

  useEffect(() => {
    if (!sharing || !teamId) return;

    let sub: Location.LocationSubscription | null = null;
    let cancelled = false;

    void (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted' || cancelled) {
        stop();
        return;
      }

      const until = sharingUntil ?? sharingUntilFromDuration(duration);
      setSharing({ sharing: true, teamId, duration, sharingUntil: until });

      sub = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced,
          timeInterval: 15_000,
          distanceInterval: 25,
        },
        (pos) => {
          const decision = shouldSendLocationUpdate(
            throttle.current,
            { lat: pos.coords.latitude, lng: pos.coords.longitude },
            haversineMeters,
          );
          if (!decision.send) return;
          throttle.current = {
            lastSentAt: Date.now(),
            lastLat: pos.coords.latitude,
            lastLng: pos.coords.longitude,
          };
          void upsertMyLocation({
            teamId,
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracyM: pos.coords.accuracy,
            sharingUntil: until,
          });
        },
      );
    })();

    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [sharing, teamId, duration, sharingUntil, setSharing, stop]);

  return {
    sharing,
    stopSharing: async () => {
      if (storeTeamId) await clearMyLocation(storeTeamId);
      stop();
    },
  };
}
