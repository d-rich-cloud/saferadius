import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

import {
  getOrCreateDeviceCredential,
  readDeviceCredential,
} from '@/features/devices/deviceCredential';
import { env } from '@/lib/env';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';

export type TeamDevice = {
  id: string;
  user_id: string;
  platform: string;
  label: string | null;
  created_at: string;
};

let deviceCheckClient: SupabaseClient | null = null;

function getDeviceCheckClient(): SupabaseClient {
  if (!isSupabaseConfigured()) {
    throw new Error('Supabase is not configured.');
  }
  if (!deviceCheckClient) {
    deviceCheckClient = createClient(env.supabaseUrl!, env.supabaseAnonKey!, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }
  return deviceCheckClient;
}

export async function registerThisDevice(pushToken?: string | null): Promise<void> {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return;
  if (!isSupabaseConfigured()) return;
  const credential = await getOrCreateDeviceCredential();
  if (!credential) return;
  const { error } = await getSupabase().rpc('register_device', {
    p_install_id: credential.installId,
    p_secret: credential.secret,
    p_platform: Platform.OS,
    p_label: Platform.OS === 'ios' ? 'iPhone' : 'Android',
    p_push_token: pushToken ?? null,
  });
  if (error && !/device_clear_pending/i.test(error.message)) throw error;
}

export async function rememberDevicePushToken(token: string): Promise<void> {
  try {
    await registerThisDevice(token);
  } catch {
    // The push token is already stored for this user. Device registration can retry later.
  }
}

export async function listTeamDevices(teamId: string): Promise<TeamDevice[]> {
  const { data, error } = await getSupabase().rpc('list_team_devices', { p_team_id: teamId });
  if (error) throw error;
  return (data ?? []) as TeamDevice[];
}

export async function requestDeviceLock(teamId: string, deviceId: string): Promise<void> {
  const { error } = await getSupabase().rpc('request_device_lock', {
    p_team_id: teamId,
    p_device_id: deviceId,
  });
  if (error) throw error;
}

/** Uses the device secret, not the user session, so it still works after that session is revoked. */
export async function pollDeviceClear(): Promise<boolean> {
  const credential = await readDeviceCredential();
  if (!credential || !isSupabaseConfigured()) return false;
  const { data, error } = await getDeviceCheckClient().rpc('poll_device_clear', {
    p_device_id: credential.installId,
    p_secret: credential.secret,
  });
  if (error) throw error;
  return Boolean((data as { pending?: boolean } | null)?.pending);
}

export async function ackDeviceClear(): Promise<void> {
  const credential = await readDeviceCredential();
  if (!credential || !isSupabaseConfigured()) return;
  const { error } = await getDeviceCheckClient().rpc('ack_device_clear', {
    p_device_id: credential.installId,
    p_secret: credential.secret,
  });
  if (error) throw error;
}
