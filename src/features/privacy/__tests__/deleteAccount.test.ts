import { ACCOUNT_DELETION_CHAT_POLICY } from '@/constants/deletion';
import { deleteAccountRemote } from '@/features/privacy/deleteAccount';

jest.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: () => true,
  getSupabase: () => ({
    auth: {
      getSession: async () => ({ data: { session: { access_token: 'tok' } } }),
    },
  }),
}));

jest.mock('@/lib/env', () => ({
  env: { supabaseUrl: 'https://example.supabase.co', supabaseAnonKey: 'anon' },
}));

describe('deleteAccountRemote', () => {
  beforeEach(() => {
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

  it('documents KEEP_REDACTED chat policy', () => {
    expect(ACCOUNT_DELETION_CHAT_POLICY).toBe('KEEP_REDACTED');
  });
});
