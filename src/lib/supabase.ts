import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { env } from '@/lib/env';
import { secureAuthStorage } from '@/lib/secureAuthStorage';

let client: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(env.supabaseUrl && env.supabaseAnonKey);
}

export function getSupabase(): SupabaseClient {
  if (!isSupabaseConfigured()) {
    throw new Error(
      'Supabase is not configured. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.',
    );
  }
  if (!client) {
    client = createClient(env.supabaseUrl!, env.supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storage: secureAuthStorage,
      },
    });
  }
  return client;
}

export function getIntelProxyBaseUrl(): string | null {
  if (!env.supabaseUrl) return null;
  return `${env.supabaseUrl.replace(/\/$/, '')}/functions/v1/intel-proxy`;
}
