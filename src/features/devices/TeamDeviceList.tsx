import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { listTeamDevices, requestDeviceLock, type TeamDevice } from '@/features/devices/api';
import { memberDisplayName } from '@/features/teams/memberIdentity';
import { useThemeColors } from '@/theme/useThemeColors';
import type { TeamMember } from '@/types/team';

export function TeamDeviceList({ teamId, members }: { teamId: string; members: TeamMember[] }) {
  const colors = useThemeColors();
  const [devices, setDevices] = useState<TeamDevice[]>([]);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void listTeamDevices(teamId)
      .then((rows) => {
        if (!cancelled) setDevices(rows);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load devices');
      });
    return () => {
      cancelled = true;
    };
  }, [teamId]);

  if (devices.length === 0 && !error) return null;

  return (
    <View style={{ gap: 8, marginTop: 8 }}>
      <Text style={{ color: colors.text, fontWeight: '700' }}>Registered phones</Text>
      <Text style={{ color: colors.textSecondary, fontSize: 12, lineHeight: 18 }}>
        Revoking one phone blocks that sign-in immediately. SafeRadius on that phone clears its own
        app data only after the app is opened and can reach the server. This does not erase the
        phone, other apps, or a phone that stays off.
      </Text>
      {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
      {devices.map((device) => {
        const member = members.find((row) => row.user_id === device.user_id);
        const name = memberDisplayName(member?.profiles?.display_name, device.user_id);
        const confirming = pendingId === device.id;
        return (
          <View key={device.id} style={{ gap: 4 }}>
            <Text style={{ color: colors.text }}>
              {name} · {device.label ?? device.platform}
            </Text>
            {confirming ? (
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Confirm revoke ${name} ${device.platform}`}
                  onPress={() => {
                    void requestDeviceLock(teamId, device.id)
                      .then(() => {
                        setDevices((rows) => rows.filter((row) => row.id !== device.id));
                        setPendingId(null);
                      })
                      .catch((e: unknown) =>
                        setError(e instanceof Error ? e.message : 'Could not revoke that phone'),
                      );
                  }}
                >
                  <Text style={{ color: colors.danger, fontWeight: '700' }}>Confirm revoke</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={() => setPendingId(null)}>
                  <Text style={{ color: colors.tint, fontWeight: '700' }}>Cancel</Text>
                </Pressable>
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Revoke ${name} ${device.platform}`}
                onPress={() => setPendingId(device.id)}
              >
                <Text style={{ color: colors.danger, fontWeight: '700' }}>Revoke this phone</Text>
              </Pressable>
            )}
          </View>
        );
      })}
    </View>
  );
}
