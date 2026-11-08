import { magicLinkErrorMessage, useAuthStore } from '@/features/auth/authStore';

const mockSignInWithOtp = jest.fn(async () => ({ error: null }));

jest.mock('@/features/push/api', () => ({
  clearPushTokensForUser: jest.fn(async () => undefined),
}));

jest.mock('@/features/locationSharing/api', () => ({
  clearMyLocation: jest.fn(async () => undefined),
}));

jest.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: () => true,
  getSupabase: () => ({
    auth: {
      signInWithOtp: (...args: unknown[]) => mockSignInWithOtp(...args),
    },
  }),
}));

describe('magic link does not create a passwordless account', () => {
  beforeEach(() => {
    mockSignInWithOtp.mockClear();
    mockSignInWithOtp.mockResolvedValue({ error: null });
    useAuthStore.setState({
      ready: true,
      session: null,
      user: null,
      error: null,
      magicLinkSent: false,
    });
  });

  it('asks GoTrue not to create a user', async () => {
    await useAuthStore.getState().signInWithMagicLink('existing@test.local');

    expect(mockSignInWithOtp).toHaveBeenCalledWith({
      email: 'existing@test.local',
      options: {
        emailRedirectTo: expect.any(String),
        shouldCreateUser: false,
      },
    });
    expect(useAuthStore.getState().magicLinkSent).toBe(true);
  });

  it('explains that a new email must use password sign-up', async () => {
    mockSignInWithOtp.mockResolvedValue({
      error: { message: 'Signups not allowed for otp' },
    });

    await expect(
      useAuthStore.getState().signInWithMagicLink('new@test.local'),
    ).rejects.toBeTruthy();

    expect(useAuthStore.getState().error).toBe(
      magicLinkErrorMessage('Signups not allowed for otp'),
    );
    expect(useAuthStore.getState().error).toContain('Create an account with a password');
    expect(useAuthStore.getState().magicLinkSent).toBe(false);
  });
});
