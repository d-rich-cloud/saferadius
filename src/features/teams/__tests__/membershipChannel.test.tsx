import TestRenderer, { act } from 'react-test-renderer';

import { useAuthStore } from '@/features/auth/authStore';
import { useTeamsBootstrap } from '@/features/teams/useTeams';

jest.mock('@/features/push/api', () => ({
  clearPushTokensForUser: jest.fn(async () => undefined),
}));

jest.mock('@/features/locationSharing/api', () => ({
  clearMyLocation: jest.fn(async () => undefined),
}));

const mockChannels = new Map<string, { subscribed: boolean }>();

jest.mock('@/features/teams/api', () => ({
  fetchMyTeams: jest.fn(async () => []),
  fetchTeamMembers: jest.fn(async () => []),
}));

jest.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ data: undefined, isLoading: false, refetch: jest.fn() }),
  useQueryClient: () => ({
    invalidateQueries: jest.fn(),
    removeQueries: jest.fn(),
  }),
}));

jest.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: () => true,
  getSupabase: () => ({
    channel(name: string) {
      const existing = mockChannels.get(name);
      const channel = {
        on() {
          if (existing?.subscribed) {
            throw new Error('cannot add `postgres_changes` callbacks after `subscribe()`');
          }
          return channel;
        },
        subscribe() {
          const row = mockChannels.get(name) ?? { subscribed: false };
          row.subscribed = true;
          mockChannels.set(name, row);
          return channel;
        },
      };
      if (!existing) mockChannels.set(name, { subscribed: false });
      return channel;
    },
    removeChannel(channel: { topic?: string }) {
      if (channel.topic) mockChannels.delete(channel.topic);
    },
  }),
}));

function TwoMembershipListeners() {
  useTeamsBootstrap();
  useTeamsBootstrap();
  return null;
}

describe('team membership realtime', () => {
  beforeEach(() => {
    mockChannels.clear();
    useAuthStore.setState({
      ready: true,
      session: null,
      user: { id: 'user-1' } as never,
      error: null,
      magicLinkSent: false,
    });
  });

  it('lets the map and the Teams screen listen at the same time', async () => {
    await act(async () => {
      TestRenderer.create(<TwoMembershipListeners />);
    });
    expect(mockChannels.size).toBe(2);
  });
});
