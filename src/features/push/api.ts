import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { env } from '@/lib/env';
import { getSupabase } from '@/lib/supabase';
import type { NotificationSettings } from '@/types/team';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export async function fetchNotificationSettings(): Promise<NotificationSettings | null> {
  const supabase = getSupabase();
  const uid = (await supabase.auth.getUser()).data.user?.id;
  if (!uid) return null;
  const { data } = await supabase
    .from('notification_settings')
    .select('*')
    .eq('user_id', uid)
    .maybeSingle();
  return (data as NotificationSettings | null) ?? null;
}

export async function upsertNotificationSettings(
  patch: Partial<Omit<NotificationSettings, 'user_id'>>,
): Promise<NotificationSettings> {
  const supabase = getSupabase();
  const uid = (await supabase.auth.getUser()).data.user?.id;
  if (!uid) throw new Error('Not signed in');
  const { data, error } = await supabase
    .from('notification_settings')
    .upsert({
      user_id: uid,
      push_enabled: patch.push_enabled ?? false,
      chat_enabled: patch.chat_enabled ?? true,
      urgent_reports_enabled: patch.urgent_reports_enabled ?? true,
      muted_team_ids: patch.muted_team_ids ?? [],
      updated_at: new Date().toISOString(),
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as NotificationSettings;
}

export async function registerForPushAsync(): Promise<string | null> {
  if (!Device.isDevice) {
    return null;
  }

  const { status: existing } = await Notifications.getPermissionsAsync();
  let finalStatus = existing;
  if (existing !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== 'granted') {
    return null;
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      // AndroidImportance.DEFAULT === 3 (avoid namespace import issues in lint)
      importance: 3,
    });
  }

  const projectId = env.easProjectId;
  const tokenResponse = await Notifications.getExpoPushTokenAsync(
    projectId ? { projectId } : undefined,
  );
  const token = tokenResponse.data;
  const supabase = getSupabase();
  const uid = (await supabase.auth.getUser()).data.user?.id;
  if (!uid) return token;

  await supabase.from('push_tokens').upsert({
    user_id: uid,
    token,
    platform: Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'unknown',
    updated_at: new Date().toISOString(),
  });
  const { rememberDevicePushToken } = await import('@/features/devices/api');
  await rememberDevicePushToken(token);

  return token;
}

export async function clearPushTokensForUser(): Promise<void> {
  const supabase = getSupabase();
  const uid = (await supabase.auth.getUser()).data.user?.id;
  if (!uid) return;
  await supabase.from('push_tokens').delete().eq('user_id', uid);
}
