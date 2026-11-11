import { ACCOUNT_DELETION_CHAT_POLICY } from '@/constants/deletion';
import {
  SIGNED_OUT_DELETE_MESSAGE,
  deleteAccountRemote,
  resolveDeleteAccountEmail,
} from '@/features/privacy/deleteAccount';

const mockGetSession = jest.fn();

jest.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: () => true,
  getSupabase: () => ({
    auth: {
      getSession: () => mockGetSession(),
    },
  }),
}));

jest.mock('@/lib/env', () => ({
  env: { supabaseUrl: 'https://example.supabase.co', supabaseAnonKey: 'anon' },
}));

describe('deleteAccountRemote', () => {
  beforeEach(() => {
    mockGetSession.mockResolvedValue({
      data: { session: { access_token: 'tok', user: { email: 'a@test.local' } } },
    });
    // @ts-expect-error test mock
    global.fetch = jest.fn();
  });

  it('requires DELETE confirmation client-side', async () => {
    const result = await deleteAccountRemote('delete');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/DELETE/);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('posts to delete-account Edge Function', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true }),
    });
    const result = await deleteAccountRemote('DELETE');
    expect(result.ok).toBe(true);
    expect(global.fetch).toHaveBeenCalledWith(
      'https://example.supabase.co/functions/v1/delete-account',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('reads the email from the current auth session', async () => {
    await expect(resolveDeleteAccountEmail()).resolves.toBe('a@test.local');
  });

  it('does not invent an email when the session is gone', async () => {
    mockGetSession.mockResolvedValue({ data: { session: null } });
    await expect(resolveDeleteAccountEmail()).resolves.toBeNull();
    expect(SIGNED_OUT_DELETE_MESSAGE).toMatch(/Sign in again/);
  });

  it('documents KEEP_REDACTED chat policy', () => {
    expect(ACCOUNT_DELETION_CHAT_POLICY).toBe('KEEP_REDACTED');
  });
});
