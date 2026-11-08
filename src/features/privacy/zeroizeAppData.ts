import AsyncStorage from '@react-native-async-storage/async-storage';
import type { QueryClient } from '@tanstack/react-query';

import { clearDeviceCredential } from '@/features/devices/deviceCredential';
import { clearMyLocation } from '@/features/locationSharing/api';
import { clearLocalDrafts } from '@/features/privacy/localDrafts';
import { clearPushTokensForUser } from '@/features/push/api';
import { useAuthStore } from '@/features/auth/authStore';
import { clearThreatCache } from '@/features/threats/threatCache';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';
import { useIntelSourcesStore } from '@/store/intelSourcesStore';
import { useLocationSharingStore } from '@/store/locationSharingStore';
import { useMapFilterStore } from '@/store/mapFilterStore';
import { useRadiusStore } from '@/store/radiusStore';
import { useSettingsStore } from '@/store/settingsStore';
import { useTeamStore } from '@/store/teamStore';
import { DEFAULT_RADIUS_ID } from '@/utils/radius';

export const ZEROIZE_PHRASE = 'ZEROIZE';

/** Same key as DisclaimerGate. Cleared so this phone must accept again. */
const DISCLAIMER_KEY = 'saferadius.disclaimer.acceptedVersion';

export type ZeroizeResult = {
  localCleared: true;
  location: 'cleared' | 'failed' | 'skipped';
  pushTokens: 'cleared' | 'failed' | 'skipped';
  session: 'revoked' | 'local-only' | 'failed';
};

/**
 * Clears SafeRadius data stored on this device and signs the user out.
 * Does not delete the account, team, chat history, or shared server rows
 * except this user's live location and push-token registration when those
 * calls succeed. Does not wipe the phone or reach a device that is off.
 */
export async function zeroizeAppData(
  queryClient: QueryClient,
  options?: { scope?: 'user' | 'remote' },
): Promise<ZeroizeResult> {
  const remote = options?.scope === 'remote';
  const sharing = useLocationSharingStore.getState();
  const teamId = sharing.teamId ?? useTeamStore.getState().activeTeamId;
  sharing.stop();

  let location: ZeroizeResult['location'] = 'skipped';
  let pushTokens: ZeroizeResult['pushTokens'] = 'skipped';
  let signedIn = false;

  if (!remote && isSupabaseConfigured()) {
    try {
      signedIn = Boolean((await getSupabase().auth.getSession()).data.session);
    } catch {
      signedIn = false;
    }
  }

  if (!remote && signedIn && teamId) {
    try {
      await clearMyLocation(teamId);
      location = 'cleared';
    } catch {
      location = 'failed';
    }
  }

  if (!remote && signedIn) {
    try {
      await clearPushTokensForUser();
      pushTokens = 'cleared';
    } catch {
      pushTokens = 'failed';
    }
  }

  await clearLocalAppData(queryClient);
  if (!remote) await clearDeviceCredential();

  const session = await endSession(remote ? 'local' : 'global');
  return { localCleared: true, location, pushTokens, session };
}

export function describeZeroizeResult(result: ZeroizeResult): string {
  const local =
    'SafeRadius data on this phone was cleared and you were signed out. Your account, teams, and chat history were not deleted. This cannot erase the phone, or a phone that is off, offline, or not in your hands.';
  const remaining: string[] = [];
  if (result.location === 'failed') remaining.push('your shared location');
  if (result.pushTokens === 'failed') remaining.push('this phone’s push registration');
  if (result.session === 'local-only' || result.session === 'failed') {
    remaining.push('the server sign-in session');
  }
  if (remaining.length === 0) return local;
  return `${local} This phone could not remove ${remaining.join(' and ')}. Those copies remain until a later signed-in request succeeds.`;
}

async function clearLocalAppData(queryClient: QueryClient): Promise<void> {
  clearLocalDrafts();
  useLocationSharingStore.getState().stop();
  useTeamStore.setState({
    activeTeamId: null,
    teams: [],
    members: [],
    myRole: null,
    removedNotice: null,
  });
  useRadiusStore.getState().setRadiusId(DEFAULT_RADIUS_ID);
  useMapFilterStore.setState({
    sortMode: 'recency',
    kinds: ['official', 'realtime_intel', 'team'],
    categories: ['violent', 'property', 'disorder', 'other'],
    timeWindowHours: null,
    minSeverity: 1,
  });
  useSettingsStore.setState({
    appearance: 'system',
    keepAwake: false,
    showServiceMarkers: true,
    stress300Markers: false,
  });
  useIntelSourcesStore.setState({ lastSuccessAt: {}, configured: {} });
  queryClient.clear();

  const keys = await AsyncStorage.getAllKeys();
  const extra = keys.filter(
    (key) =>
      key === 'saferadius.activeTeam' ||
      key === 'saferadius.locationSharing.v1' ||
      key === 'saferadius.mapFilters.v1' ||
      key === 'saferadius.radius' ||
      key === 'saferadius.settings.v1' ||
      key === 'saferadius.intelSources' ||
      key === DISCLAIMER_KEY ||
      (key.startsWith('sb-') && key.includes('auth-token')),
  );
  if (extra.length > 0) await AsyncStorage.multiRemove(extra);
  await clearThreatCache();
}

async function endSession(scope: 'global' | 'local'): Promise<ZeroizeResult['session']> {
  if (scope === 'local') {
    try {
      if (isSupabaseConfigured()) {
        await getSupabase().auth.signOut({ scope: 'local' });
      }
      useAuthStore.setState({ session: null, user: null, error: null, magicLinkSent: false });
      return 'local-only';
    } catch {
      useAuthStore.setState({ session: null, user: null, error: null, magicLinkSent: false });
      return 'failed';
    }
  }
  try {
    await useAuthStore.getState().signOut();
    useAuthStore.setState({ session: null, user: null, error: null, magicLinkSent: false });
    return 'revoked';
  } catch {
    try {
      if (isSupabaseConfigured()) {
        await getSupabase().auth.signOut({ scope: 'local' });
      }
      useAuthStore.setState({ session: null, user: null, error: null, magicLinkSent: false });
      return 'local-only';
    } catch {
      useAuthStore.setState({ session: null, user: null, error: null, magicLinkSent: false });
      return 'failed';
    }
  }
}
