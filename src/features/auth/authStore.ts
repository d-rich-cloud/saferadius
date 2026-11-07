import type { Session, User } from '@supabase/supabase-js';
import { create } from 'zustand';

import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';

type AuthState = {
  ready: boolean;
  session: Session | null;
  user: User | null;
  error: string | null;
  init: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName?: string) => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
};

export const useAuthStore = create<AuthState>((set) => ({
  ready: false,
  session: null,
  user: null,
  error: null,
  clearError: () => set({ error: null }),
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
      options: { data: { display_name: displayName } },
    });
    if (error) {
      set({ error: error.message });
      throw error;
    }
    if (data.user && displayName) {
      await supabase.from('profiles').upsert({
        id: data.user.id,
        display_name: displayName,
      });
    }
    set({ session: data.session, user: data.user, error: null });
  },
  signOut: async () => {
    if (!isSupabaseConfigured()) {
      set({ session: null, user: null });
      return;
    }
    await getSupabase().auth.signOut();
    set({ session: null, user: null });
  },
}));
