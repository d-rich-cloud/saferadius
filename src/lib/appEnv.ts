import Constants from 'expo-constants';

import { env } from '@/lib/env';

export type AppChannel = 'development' | 'preview' | 'production';

export function getAppChannel(): AppChannel {
  const fromExtra = (Constants.expoConfig?.extra as { appChannel?: string } | undefined)
    ?.appChannel;
  const fromEnv = process.env.EXPO_PUBLIC_APP_CHANNEL;
  const raw = (fromExtra ?? fromEnv ?? 'development').toLowerCase();
  if (raw === 'production' || raw === 'preview' || raw === 'development') return raw;
  return 'development';
}

export function isProductionLike(): boolean {
  const channel = getAppChannel();
  return channel === 'production' || channel === 'preview';
}

export function allowMockThreats(): boolean {
  if (isProductionLike()) return false;
  return Boolean(env.useMockThreats ?? env.useIntelMocks ?? __DEV__);
}

/**
 * Fails loudly in preview/production when required public env is missing.
 * Call once at startup.
 */
export function assertRequiredPublicEnv(): void {
  const channel = getAppChannel();
  if (channel === 'development') return;

  const missing: string[] = [];
  if (!env.supabaseUrl) missing.push('EXPO_PUBLIC_SUPABASE_URL');
  if (!env.supabaseAnonKey) missing.push('EXPO_PUBLIC_SUPABASE_ANON_KEY');

  if (missing.length) {
    const message = `SafeRadius misconfigured (${channel}): missing ${missing.join(', ')}`;
    console.error(message);
    throw new Error(message);
  }

  // Production must not point at local Supabase
  if (channel === 'production') {
    const url = env.supabaseUrl ?? '';
    if (
      url.includes('127.0.0.1') ||
      url.includes('localhost') ||
      url.includes('10.0.2.2') ||
      url.includes(':54321')
    ) {
      throw new Error('Production build must not use a local Supabase URL.');
    }
  }
}

export function gatedLog(...args: unknown[]): void {
  if (isProductionLike()) return;
  console.log(...args);
}
