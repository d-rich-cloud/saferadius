import AsyncStorage from '@react-native-async-storage/async-storage';
import type { QueryClient } from '@tanstack/react-query';

import { useAuthStore } from '@/features/auth/authStore';
import { onClearLocalDrafts } from '@/features/privacy/localDrafts';
import { deleteAccountRemote } from '@/features/privacy/deleteAccount';
import { describeZeroizeResult, zeroizeAppData } from '@/features/privacy/zeroizeAppData';
import { leaveTeam, removeMember } from '@/features/teams/api';
import { writeThreatCache } from '@/features/threats/threatCache';
import { useIntelSourcesStore } from '@/store/intelSourcesStore';
import { useLocationSharingStore } from '@/store/locationSharingStore';
import { useMapFilterStore } from '@/store/mapFilterStore';
import { useRadiusStore } from '@/store/radiusStore';
import { useSettingsStore } from '@/store/settingsStore';
import { useTeamStore } from '@/store/teamStore';

const mockClearLocation = jest.fn();
const mockClearPush = jest.fn();
const mockGetSession = jest.fn();
const mockLocalSignOut = jest.fn();
const mockAuthSignOut = jest.fn();

jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK: 'AFTER_FIRST_UNLOCK',
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-crypto', () => ({
  randomUUID: () => '00000000-0000-4000-8000-000000000001',
  getRandomBytesAsync: async () => new Uint8Array(32),
}));

jest.mock('@react-native-async-storage/async-storage', () => {
  return jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock');
});

jest.mock('@/features/locationSharing/api', () => ({
  clearMyLocation: (...args: unknown[]) => mockClearLocation(...args),
}));

jest.mock('@/features/push/api', () => ({
  clearPushTokensForUser: (...args: unknown[]) => mockClearPush(...args),
}));

jest.mock('@/features/privacy/deleteAccount', () => ({
  deleteAccountRemote: jest.fn(async () => ({ ok: true })),
}));

jest.mock('@/features/teams/api', () => ({
  leaveTeam: jest.fn(async () => undefined),
  removeMember: jest.fn(async () => undefined),
}));

jest.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: () => true,
  getSupabase: () => ({
    auth: {
      getSession: () => mockGetSession(),
      signOut: (options?: { scope?: string }) => mockLocalSignOut(options),
    },
    from() {
      throw new Error('zeroize must not read or delete tables');
    },
    rpc() {
      throw new Error('zeroize must not call team or account RPCs');
    },
  }),
}));

describe('zeroizeAppData', () => {
  const queryClient = { clear: jest.fn() } as unknown as QueryClient;

  beforeEach(async () => {
    mockClearLocation.mockReset();
    mockClearPush.mockReset();
    mockGetSession.mockReset();
    mockLocalSignOut.mockReset();
    mockAuthSignOut.mockReset();
    (deleteAccountRemote as jest.Mock).mockClear();
    (leaveTeam as jest.Mock).mockClear();
    (removeMember as jest.Mock).mockClear();
    (queryClient.clear as jest.Mock).mockClear();
    await AsyncStorage.clear();
    mockGetSession.mockResolvedValue({ data: { session: { access_token: 'token' } } });
    mockClearLocation.mockResolvedValue(undefined);
    mockClearPush.mockResolvedValue(undefined);
    mockAuthSignOut.mockResolvedValue(undefined);
    mockLocalSignOut.mockResolvedValue({ error: null });
    useAuthStore.setState({
      ready: true,
      session: { access_token: 'token' } as never,
      user: { id: 'user-1' } as never,
      error: null,
      magicLinkSent: false,
      signOut: mockAuthSignOut,
    });
    useTeamStore.setState({
      activeTeamId: 'team-1',
      teams: [
        {
          id: 'team-1',
          name: 'Smoke',
          invite_code: 'SMOKE',
          created_at: '2026-01-01T00:00:00Z',
          asset_user_id: 'user-1',
        },
      ],
      members: [],
      myRole: 'owner',
      removedNotice: 'kept',
    });
    useLocationSharingStore.setState({
      sharing: true,
      teamId: 'team-1',
      duration: 'until_off',
      sharingUntil: null,
    });
    useRadiusStore.getState().setRadiusId('1_mile');
    useMapFilterStore.setState({ minSeverity: 4, timeWindowHours: 1 });
    useSettingsStore.setState({ keepAwake: true, appearance: 'night', stress300Markers: true });
    useIntelSourcesStore.setState({ lastSuccessAt: { mock: '2026-01-01T00:00:00Z' } });
    await AsyncStorage.setItem('saferadius.disclaimer.acceptedVersion', '1');
    await AsyncStorage.setItem('sb-local-auth-token', 'secret');
    await writeThreatCache(41.8, -87.6, 240, {
      incidents: [],
      providerResults: [],
      fetchedAt: '2026-01-01T00:00:00Z',
      freshness: 'mock',
      isOfflineCache: true,
      kindCounts: { official: 0, realtime_intel: 0, team: 0 },
      sourceFreshness: [],
    });
  });

  it('clears local app data and does not delete the account or team', async () => {
    const draft = { value: 'unsent' };
    const stop = onClearLocalDrafts(() => {
      draft.value = '';
    });

    const result = await zeroizeAppData(queryClient);

    expect(result).toEqual({
      localCleared: true,
      location: 'cleared',
      pushTokens: 'cleared',
      session: 'revoked',
    });
    expect(mockClearLocation).toHaveBeenCalledWith('team-1');
    expect(mockClearPush).toHaveBeenCalled();
    expect(mockAuthSignOut).toHaveBeenCalled();
    expect(deleteAccountRemote).not.toHaveBeenCalled();
    expect(leaveTeam).not.toHaveBeenCalled();
    expect(removeMember).not.toHaveBeenCalled();
    expect(queryClient.clear).toHaveBeenCalled();
    expect(useTeamStore.getState().activeTeamId).toBeNull();
    expect(useTeamStore.getState().teams).toEqual([]);
    expect(useLocationSharingStore.getState().sharing).toBe(false);
    expect(useRadiusStore.getState().radiusId).toBe('3_blocks');
    expect(useMapFilterStore.getState().minSeverity).toBe(1);
    expect(useSettingsStore.getState().keepAwake).toBe(false);
    expect(useSettingsStore.getState().appearance).toBe('system');
    expect(useIntelSourcesStore.getState().lastSuccessAt).toEqual({});
    expect(useAuthStore.getState().user).toBeNull();
    expect(draft.value).toBe('');
    expect(await AsyncStorage.getItem('saferadius.disclaimer.acceptedVersion')).toBeNull();
    expect(await AsyncStorage.getItem('sb-local-auth-token')).toBeNull();
    expect(await AsyncStorage.getItem('saferadius.threats.v1:41.8:-87.6:240')).toBeNull();
    stop();
  });

  it('still clears this phone when the server cleanup fails', async () => {
    mockClearLocation.mockRejectedValue(new Error('offline'));
    mockClearPush.mockResolvedValue(undefined);
    mockAuthSignOut.mockRejectedValue(new Error('offline'));

    const result = await zeroizeAppData(queryClient);

    expect(result.location).toBe('failed');
    expect(result.pushTokens).toBe('cleared');
    expect(result.session).toBe('local-only');
    expect(result.localCleared).toBe(true);
    expect(mockLocalSignOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(useTeamStore.getState().teams).toEqual([]);
    expect(useAuthStore.getState().user).toBeNull();
    expect(deleteAccountRemote).not.toHaveBeenCalled();
    expect(describeZeroizeResult(result)).toMatch(/could not remove your shared location/i);
    expect(describeZeroizeResult(result)).toMatch(/server sign-in session/i);
    expect(describeZeroizeResult(result)).not.toMatch(/guaranteed/i);
  });

  it('clears local data when there is no session to authorize server cleanup', async () => {
    mockGetSession.mockRejectedValue(new Error('offline'));

    const result = await zeroizeAppData(queryClient);

    expect(result.location).toBe('skipped');
    expect(result.pushTokens).toBe('skipped');
    expect(mockClearLocation).not.toHaveBeenCalled();
    expect(mockClearPush).not.toHaveBeenCalled();
    expect(useLocationSharingStore.getState().sharing).toBe(false);
    expect(useTeamStore.getState().activeTeamId).toBeNull();
    expect(deleteAccountRemote).not.toHaveBeenCalled();
  });

  it('clears only this phone when a remote request is delivered', async () => {
    const result = await zeroizeAppData(queryClient, { scope: 'remote' });

    expect(result.localCleared).toBe(true);
    expect(result.location).toBe('skipped');
    expect(result.pushTokens).toBe('skipped');
    expect(mockClearLocation).not.toHaveBeenCalled();
    expect(mockClearPush).not.toHaveBeenCalled();
    expect(mockAuthSignOut).not.toHaveBeenCalled();
    expect(mockLocalSignOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(deleteAccountRemote).not.toHaveBeenCalled();
    expect(leaveTeam).not.toHaveBeenCalled();
    expect(removeMember).not.toHaveBeenCalled();
    expect(useTeamStore.getState().teams).toEqual([]);
    expect(useAuthStore.getState().user).toBeNull();
  });
});
