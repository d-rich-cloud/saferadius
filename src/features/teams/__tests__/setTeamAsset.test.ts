import { setTeamAsset } from '@/features/teams/api';

const mockRpc = jest.fn();

jest.mock('@/lib/supabase', () => ({
  getSupabase: () => ({
    rpc: (...args: unknown[]) => mockRpc(...args),
  }),
}));

const team = {
  id: 'team-1',
  name: 'Smoke',
  invite_code: 'SMOKE',
  created_at: '2026-01-01T00:00:00Z',
  asset_user_id: 'user-a',
};

describe('setTeamAsset', () => {
  beforeEach(() => {
    mockRpc.mockReset();
  });

  it('sends the member id for an owner or admin', async () => {
    mockRpc.mockResolvedValue({ data: team, error: null });
    await expect(setTeamAsset('team-1', 'user-a')).resolves.toEqual(team);
    expect(mockRpc).toHaveBeenCalledWith('set_team_asset', {
      p_team_id: 'team-1',
      p_user_id: 'user-a',
    });
  });

  it('sends null to clear', async () => {
    mockRpc.mockResolvedValue({ data: { ...team, asset_user_id: null }, error: null });
    const cleared = await setTeamAsset('team-1', null);
    expect(cleared.asset_user_id).toBeNull();
    expect(mockRpc).toHaveBeenCalledWith('set_team_asset', {
      p_team_id: 'team-1',
      p_user_id: null,
    });
  });

  it('explains a denied member or nonmember', async () => {
    mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'forbidden' } });
    await expect(setTeamAsset('team-1', 'user-a')).rejects.toThrow(/permission/i);
    mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'not_a_member' } });
    await expect(setTeamAsset('team-1', 'user-a')).rejects.toThrow(/not a member/i);
  });

  it('explains a non-member target', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: 'asset_not_member' } });
    await expect(setTeamAsset('team-1', 'outsider')).rejects.toThrow(/current member/i);
  });
});
