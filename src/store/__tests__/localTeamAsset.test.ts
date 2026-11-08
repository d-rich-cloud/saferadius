import { useTeamStore } from '@/store/teamStore';

const team = {
  id: 'team-1',
  name: 'A',
  invite_code: 'A',
  created_at: '2026-01-01',
  asset_user_id: 'user-a',
};

describe('shared team asset on the team row', () => {
  beforeEach(() => {
    useTeamStore.setState({
      teams: [],
      members: [],
      activeTeamId: null,
      myRole: null,
      removedNotice: null,
    });
  });

  it('keeps the designation on the team returned by the server', () => {
    useTeamStore.getState().setTeams([team]);
    expect(useTeamStore.getState().teams[0]?.asset_user_id).toBe('user-a');
    useTeamStore.getState().setTeams([{ ...team, asset_user_id: null }]);
    expect(useTeamStore.getState().teams[0]?.asset_user_id).toBeNull();
  });

  it('drops the team, and its asset, when the user is removed', () => {
    useTeamStore.setState({ teams: [team], activeTeamId: 'team-1' });
    useTeamStore.getState().handleRemovedFromTeam('team-1');
    expect(useTeamStore.getState().teams).toEqual([]);
    expect(useTeamStore.getState().activeTeamId).toBeNull();
  });
});
