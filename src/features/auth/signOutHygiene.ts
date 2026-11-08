import AsyncStorage from '@react-native-async-storage/async-storage';
import type { QueryClient } from '@tanstack/react-query';

import { clearPushTokensForUser } from '@/features/push/api';
import { clearMyLocation } from '@/features/locationSharing/api';
import { useLocationSharingStore } from '@/store/locationSharingStore';
import { useTeamStore } from '@/store/teamStore';

/**
 * Sign-out hygiene.
 * Kept on device: radius preference + map filters (per-device UX).
 * Cleared: query cache, active team, location sharing, push tokens, intel last-success hints optional.
 */
export async function performSignOutHygiene(queryClient: QueryClient): Promise<void> {
  const sharing = useLocationSharingStore.getState();
  if (sharing.sharing && sharing.teamId) {
    try {
      await clearMyLocation(sharing.teamId);
    } catch {
      // best-effort
    }
  }
  sharing.stop();

  try {
    await clearPushTokensForUser();
  } catch {
    // best-effort
  }

  useTeamStore.getState().setActiveTeamId(null);
  useTeamStore.setState({
    teams: [],
    members: [],
    myRole: null,
    removedNotice: null,
  });

  queryClient.clear();

  // Clear persisted team id key explicitly (zustand persist may lag)
  await AsyncStorage.removeItem('saferadius.activeTeam');
  await AsyncStorage.removeItem('saferadius.locationSharing.v1');
}
