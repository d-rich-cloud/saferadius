import { env } from '@/lib/env';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';

export type DeleteAccountResult = { ok: true } | { ok: false; error: string; code?: string };

export const SIGNED_OUT_DELETE_MESSAGE = 'Sign in again before deleting your account.';

export async function resolveDeleteAccountEmail(): Promise<string | null> {
  if (!isSupabaseConfigured()) return null;
  const session = (await getSupabase().auth.getSession()).data.session;
  const email = session?.user?.email?.trim();
  return email ? email : null;
}

export async function deleteAccountRemote(confirm: string): Promise<DeleteAccountResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: 'Supabase is not configured.' };
  }
  if (confirm !== 'DELETE') {
    return { ok: false, error: 'Type DELETE to confirm.' };
  }

  const session = (await getSupabase().auth.getSession()).data.session;
  if (!session?.access_token) {
    return { ok: false, error: 'Not signed in.' };
  }

  const base = env.supabaseUrl?.replace(/\/$/, '');
  if (!base) return { ok: false, error: 'Missing Supabase URL.' };

  const response = await fetch(`${base}/functions/v1/delete-account`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      apikey: env.supabaseAnonKey ?? '',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ confirm: 'DELETE' }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    error?: string;
    message?: string;
    ok?: boolean;
  };

  if (!response.ok) {
    return {
      ok: false,
      code: payload.error,
      error: payload.message ?? payload.error ?? `HTTP ${response.status}`,
    };
  }
  return { ok: true };
}
