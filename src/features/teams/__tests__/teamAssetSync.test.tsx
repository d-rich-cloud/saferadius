import TestRenderer, { act } from 'react-test-renderer';

import { useAuthStore } from '@/features/auth/authStore';
import { useTeamsBootstrap } from '@/features/teams/useTeams';
import { useTeamStore } from '@/store/teamStore';

jest.mock('@/features/push/api', () => ({
  clearPushTokensForUser: jest.fn(async () => undefined),
}));

jest.mock('@/features/locationSharing/api', () => ({
  clearMyLocation: jest.fn(async () => undefined),
}));

jest.mock('@/features/teams/api', () => ({
  fetchMyTeams: jest.fn(async () => []),
  fetchTeamMembers: jest.fn(async () => []),
}));

const mockInvalidateQueries = jest.fn();

jest.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ data: undefined, isLoading: false, refetch: jest.fn() }),
  useQueryClient: () => ({
    invalidateQueries: mockInvalidateQueries,
    removeQueries: jest.fn(),
  }),
}));

type ChangeHandler = (payload: { new: Record<string, unknown> }) => void;
const mockHandlers: ChangeHandler[] = [];

jest.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: () => true,
  getSupabase: () => ({
    channel() {
      const channel = {
        on(_event: string, filter: { event?: string }, cb: ChangeHandler) {
          if (filter.event === 'UPDATE') mockHandlers.push(cb);
          return channel;
        },
        subscribe() {
          return channel;
        },
      };
      return channel;
    },
    removeChannel() {
      return undefined;
    },
  }),
}));

function Listener() {
  useTeamsBootstrap();
  return null;
}

describe('shared team asset sync', () => {
  beforeEach(() => {
    mockHandlers.length = 0;
    mockInvalidateQueries.mockClear();
    useAuthStore.setState({
      ready: true,
      session: null,
      user: { id: 'user-1' } as never,
      error: null,
      magicLinkSent: false,
    });
    useTeamStore.setState({
      activeTeamId: 'team-1',
      teams: [
        {
          id: 'team-1',
          name: 'Smoke',
          invite_code: 'SMOKE',
          created_at: '2026-01-01T00:00:00Z',
          asset_user_id: null,
        },
      ],
      members: [],
      myRole: 'member',
      removedNotice: null,
    });
  });

  it('applies a team update to the shared asset', async () => {
    await act(async () => {
      TestRenderer.create(<Listener />);
    });
    expect(mockHandlers).toHaveLength(1);
    await act(async () => {
      mockHandlers[0]?.({ new: { id: 'team-1', asset_user_id: 'user-a' } });
    });
    expect(useTeamStore.getState().teams[0]?.asset_user_id).toBe('user-a');
    expect(mockInvalidateQueries).toHaveBeenCalledWith({ queryKey: ['my-teams', 'user-1'] });
  });
});
