import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import {
  fetchNotificationSettings,
  registerForPushAsync,
  upsertNotificationSettings,
} from '@/features/push/api';
import { flatStyle } from '@/theme/flatStyle';
import { useThemeColors } from '@/theme/useThemeColors';
import type { NotificationSettings } from '@/types/team';

export default function NotificationsSettingsScreen() {
  const colors = useThemeColors();
  const [settings, setSettings] = useState<NotificationSettings | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    void fetchNotificationSettings().then(setSettings);
  }, []);

  const update = async (patch: Partial<NotificationSettings>) => {
    const next = await upsertNotificationSettings({
      push_enabled: patch.push_enabled ?? settings?.push_enabled ?? false,
      chat_enabled: patch.chat_enabled ?? settings?.chat_enabled ?? true,
      urgent_reports_enabled:
        patch.urgent_reports_enabled ?? settings?.urgent_reports_enabled ?? true,
      muted_team_ids: patch.muted_team_ids ?? settings?.muted_team_ids ?? [],
    });
    setSettings(next);
  };

  return (
    <View style={flatStyle([styles.wrap, { backgroundColor: colors.background }])}>
      <Text style={[styles.title, { color: colors.text }]}>Push notifications</Text>
      <Text style={{ color: colors.textSecondary, lineHeight: 22 }}>
        Off by default. Enabling requests permission and registers an Expo push token. Tokens are
        removed on sign-out. Push is sent server-side only.
      </Text>
      {status ? <Text style={{ color: colors.tint }}>{status}</Text> : null}

      <View style={[styles.row, { borderColor: colors.border }]}>
        <Text style={{ color: colors.text, flex: 1, fontWeight: '700' }}>Enable push</Text>
        <Switch
          value={settings?.push_enabled ?? false}
          onValueChange={(value) => {
            void (async () => {
              if (value) {
                const token = await registerForPushAsync();
                if (!token) {
                  setStatus(
                    'Permission denied or device unsupported (need a real device / dev build).',
                  );
                  return;
                }
                setStatus('Push enabled');
              }
              await update({ push_enabled: value });
            })();
          }}
        />
      </View>
      <View style={[styles.row, { borderColor: colors.border }]}>
        <Text style={{ color: colors.text, flex: 1 }}>Chat messages</Text>
        <Switch
          value={settings?.chat_enabled ?? true}
          onValueChange={(value) => void update({ chat_enabled: value })}
        />
      </View>
      <View style={[styles.row, { borderColor: colors.border }]}>
        <Text style={{ color: colors.text, flex: 1 }}>Urgent team reports (severity ≥ 4)</Text>
        <Switch
          value={settings?.urgent_reports_enabled ?? true}
          onValueChange={(value) => void update({ urgent_reports_enabled: value })}
        />
      </View>

      <Pressable
        style={[styles.btn, { borderColor: colors.border }]}
        onPress={() => {
          void registerForPushAsync().then((token) =>
            setStatus(token ? 'Token refreshed' : 'Could not get push token'),
          );
        }}
      >
        <Text style={{ color: colors.text, fontWeight: '700' }}>Refresh push token</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: 20, gap: 14 },
  title: { fontSize: 24, fontWeight: '800' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 12,
  },
  btn: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
