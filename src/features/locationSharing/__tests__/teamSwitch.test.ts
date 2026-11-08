import { teamToClearOnSwitch } from '@/features/locationSharing/teamSwitch';

describe('team location cleanup on switch', () => {
  it('clears the previous team when sharing and the active team changes', () => {
    expect(teamToClearOnSwitch(true, 'team-a', 'team-b')).toBe('team-a');
  });

  it('does nothing when sharing is off or the team is unchanged', () => {
    expect(teamToClearOnSwitch(false, 'team-a', 'team-b')).toBeNull();
    expect(teamToClearOnSwitch(true, 'team-a', 'team-a')).toBeNull();
    expect(teamToClearOnSwitch(true, null, 'team-b')).toBeNull();
  });
});
