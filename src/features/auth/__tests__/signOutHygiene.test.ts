import type { QueryClient } from '@tanstack/react-query';

import { performSignOutHygiene } from '@/features/auth/signOutHygiene';
import { useLocationSharingStore } from '@/store/locationSharingStore';
import { useTeamStore } from '@/store/teamStore';

jest.mock('@/features/push/api', () => ({
  clearPushTokensForUser: jest.fn(async () => undefined),
}));

jest.mock('@/features/locationSharing/api', () => ({
  clearMyLocation: jest.fn(async () => undefined),
}));

jest.mock('@react-native-async-storage/async-storage', () => {
  return jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock');
});

describe('performSignOutHygiene', () => {
  it('clears query cache, active team, and location sharing', async () => {
    const clear = jest.fn();
    const queryClient = { clear } as unknown as QueryClient;

    useTeamStore.setState({
      activeTeamId: 'team-1',
      teams: [],
      members: [],
    });
    useLocationSharingStore.setState({
      sharing: true,
      teamId: 'team-1',
      duration: 'until_off',
      sharingUntil: null,
    });

    await performSignOutHygiene(queryClient);

    expect(clear).toHaveBeenCalled();
    expect(useTeamStore.getState().activeTeamId).toBeNull();
    expect(useTeamStore.getState().teams).toEqual([]);
    expect(useLocationSharingStore.getState().sharing).toBe(false);
  });
});
