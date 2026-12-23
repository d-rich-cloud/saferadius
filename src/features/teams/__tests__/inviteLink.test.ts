import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  buildTeamInviteUrl,
  captureInviteFromUrl,
  clearPendingInviteCode,
  inviteShareMessage,
  parseInviteCodeFromUrl,
  readPendingInviteCode,
  writePendingInviteCode,
} from '@/features/teams/inviteLink';

describe('inviteLink', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('builds a saferadius://join deep link with normalized code', () => {
    expect(buildTeamInviteUrl('abc12345')).toBe('saferadius://join?code=ABC12345');
  });

  it('parses invite codes from query and path forms', () => {
    expect(parseInviteCodeFromUrl('saferadius://join?code=abc12345')).toBe('ABC12345');
    expect(parseInviteCodeFromUrl('saferadius://join/XYZ98765')).toBe('XYZ98765');
    expect(parseInviteCodeFromUrl('saferadius://auth/callback')).toBeNull();
    expect(parseInviteCodeFromUrl('saferadius://join?code=bad')).toBeNull();
  });

  it('persists pending invite codes from URLs', async () => {
    await expect(captureInviteFromUrl('saferadius://join?code=teamjoin1')).resolves.toBe(
      'TEAMJOIN1',
    );
    await expect(readPendingInviteCode()).resolves.toBe('TEAMJOIN1');
    await clearPendingInviteCode();
    await expect(readPendingInviteCode()).resolves.toBeNull();
  });

  it('includes code and link in share message', () => {
    const message = inviteShareMessage('share12');
    expect(message).toContain('SHARE12');
    expect(message).toContain('saferadius://join?code=SHARE12');
  });

  it('rejects invalid codes on write', async () => {
    await expect(writePendingInviteCode('nope')).rejects.toThrow();
  });
});
