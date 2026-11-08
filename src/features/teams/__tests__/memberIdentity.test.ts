import {
  canEditTeamAsset,
  memberColor,
  memberDisplayName,
  memberInitial,
  teamMemberAccessibilityLabel,
} from '@/features/teams/memberIdentity';

describe('member identity', () => {
  it('keeps a stable color for the same teammate and can differ for another', () => {
    expect(memberColor('user-a')).toBe(memberColor('user-a'));
    const colors = new Set(['user-a', 'user-b', 'user-c', 'user-d'].map(memberColor));
    expect(colors.size).toBeGreaterThan(1);
  });

  it('uses the display name initial, then a short id', () => {
    expect(memberInitial('Ada', 'user-a')).toBe('A');
    expect(memberInitial('  ', 'bcde1234')).toBe('B');
    expect(memberDisplayName(null, 'abcdef12-rest')).toBe('Teammate abcdef12');
  });

  it('describes a team asset without calling it a target', () => {
    const label = teamMemberAccessibilityLabel({
      displayName: 'Ada',
      userId: 'user-a',
      role: 'member',
      isAsset: true,
    });
    expect(label.startsWith('Team asset. Ada')).toBe(true);
    expect(label.toLowerCase()).not.toContain('bullseye');
    expect(label.toLowerCase()).not.toContain('target');
  });

  it('lets only an owner or admin change the shared asset', () => {
    expect(canEditTeamAsset('owner')).toBe(true);
    expect(canEditTeamAsset('admin')).toBe(true);
    expect(canEditTeamAsset('member')).toBe(false);
    expect(canEditTeamAsset(null)).toBe(false);
  });
});
