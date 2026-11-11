import type { Session, User } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { create } from 'zustand';

import { clearPushTokensForUser } from '@/features/push/api';
import { clearMyLocation } from '@/features/locationSharing/api';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';
import { useLocationSharingStore } from '@/store/locationSharingStore';

type AuthState = {
  ready: boolean;
  session: Session | null;
  user: User | null;
  error: string | null;
  magicLinkSent: boolean;
  init: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName?: string) => Promise<void>;
  signInWithMagicLink: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
};

const redirectTo = Linking.createURL('auth/callback');

/**
 * A magic link must not register a new user. Local GoTrue creates a
 * passwordless account when shouldCreateUser is true, and that email then
 * returns "User already registered" from sign-up and "Invalid login
 * credentials" from password sign-in.
 */
export function magicLinkErrorMessage(message: string): string {
  if (/signups not allowed for otp/i.test(message)) {
    return 'No account for that email yet. Create an account with a password first. A magic link only signs in an existing account.';
  }
  return message;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  ready: false,
  session: null,
  user: null,
  error: null,
  magicLinkSent: false,
  clearError: () => set({ error: null, magicLinkSent: false }),
  init: async () => {
    if (!isSupabaseConfigured()) {
      set({ ready: true, session: null, user: null });
      return;
    }
    const supabase = getSupabase();
    const { data } = await supabase.auth.getSession();
    set({
      ready: true,
      session: data.session,
      user: data.session?.user ?? null,
    });
    supabase.auth.onAuthStateChange((_event, session) => {
      set({ session, user: session?.user ?? null });
    });

    // Handle magic-link deep link if app opened from URL
    const initial = await Linking.getInitialURL();
    if (initial) {
      await handleAuthUrl(initial);
    }
    Linking.addEventListener('url', ({ url }) => {
      void handleAuthUrl(url);
    });
  },
  signIn: async (email, password) => {
    const supabase = getSupabase();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      set({ error: error.message });
      throw error;
    }
    set({ session: data.session, user: data.user, error: null });
  },
  signUp: async (email, password, displayName) => {
    const supabase = getSupabase();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { display_name: displayName },
        emailRedirectTo: redirectTo,
      },
    });
    if (error) {
      set({ error: error.message });
      throw error;
    }
    if (data.user && displayName) {
      await supabase.from('profiles').upsert({
        id: data.user.id,
        display_name: displayName.trim(),
      });
    }
    set({ session: data.session, user: data.user, error: null });
  },
  signInWithMagicLink: async (email) => {
    const supabase = getSupabase();
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: {
        emailRedirectTo: redirectTo,
        shouldCreateUser: false,
      },
    });
    if (error) {
      set({ error: magicLinkErrorMessage(error.message), magicLinkSent: false });
      throw error;
    }
    set({ error: null, magicLinkSent: true });
  },
  signOut: async () => {
    const sharing = useLocationSharingStore.getState();
    if (sharing.sharing && sharing.teamId) {
      try {
        await clearMyLocation(sharing.teamId);
      } catch {
        // best-effort
      }
      sharing.stop();
    }
    try {
      await clearPushTokensForUser();
    } catch {
      // best-effort
    }
    if (!isSupabaseConfigured()) {
      set({ session: null, user: null });
      return;
    }
    const supabase = getSupabase();
    try {
      const { error } = await supabase.auth.signOut();
      if (error) await supabase.auth.signOut({ scope: 'local' });
    } catch {
      await supabase.auth.signOut({ scope: 'local' });
    }
    set({ session: null, user: null });
  },
}));

async function handleAuthUrl(url: string): Promise<void> {
  if (!isSupabaseConfigured()) return;
  try {
    const parsed = new URL(url);
    // Supabase may return tokens in hash fragment
    const hash = parsed.hash?.replace(/^#/, '') ?? '';
    const query = parsed.searchParams;
    const params = new URLSearchParams(hash || undefined);
    const access_token = params.get('access_token') ?? query.get('access_token');
    const refresh_token = params.get('refresh_token') ?? query.get('refresh_token');
    if (access_token && refresh_token) {
      const { data, error } = await getSupabase().auth.setSession({
        access_token,
        refresh_token,
      });
      if (!error && data.session) {
        useAuthStore.setState({
          session: data.session,
          user: data.session.user,
          error: null,
        });
      }
    }
  } catch {
    // ignore malformed deep links
  }
}

export function getMagicLinkRedirectUrl(): string {
  return redirectTo;
}
