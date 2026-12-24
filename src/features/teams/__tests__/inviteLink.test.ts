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

  it('leads the share message with the plain join code and instructions', () => {
    const message = inviteShareMessage('share12');
    const codeIndex = message.indexOf('SHARE12');
    const linkIndex = message.indexOf('saferadius://join?code=SHARE12');
    expect(message.startsWith('Join my SafeRadius team with this code: SHARE12')).toBe(true);
    expect(message).toContain('Settings → Teams');
    expect(message).toContain('tap Join');
    expect(codeIndex).toBeGreaterThanOrEqual(0);
    expect(linkIndex).toBeGreaterThan(codeIndex);
  });

  it('rejects invalid codes on write', async () => {
    await expect(writePendingInviteCode('nope')).rejects.toThrow();
  });
});
