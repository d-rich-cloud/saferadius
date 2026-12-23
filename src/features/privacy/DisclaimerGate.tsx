import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  DISCLAIMER_BULLETS,
  DISCLAIMER_VERSION,
  NOT_FOR_EMERGENCIES_LINE,
} from '@/constants/disclaimer';
import { useAuthStore } from '@/features/auth/authStore';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';
import { useThemeColors } from '@/theme/useThemeColors';

const LOCAL_KEY = 'saferadius.disclaimer.acceptedVersion';

async function readLocalAccepted(): Promise<string | null> {
  return AsyncStorage.getItem(LOCAL_KEY);
}

async function writeLocalAccepted(version: string): Promise<void> {
  await AsyncStorage.setItem(LOCAL_KEY, version);
}

async function readRemoteAccepted(): Promise<string | null> {
  if (!isSupabaseConfigured()) return null;
  const uid = (await getSupabase().auth.getUser()).data.user?.id;
  if (!uid) return null;
  const { data } = await getSupabase()
    .from('profiles')
    .select('disclaimer_version_accepted')
    .eq('id', uid)
    .maybeSingle();
  return data?.disclaimer_version_accepted ?? null;
}

async function writeRemoteAccepted(version: string): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const uid = (await getSupabase().auth.getUser()).data.user?.id;
  if (!uid) return;
  await getSupabase().from('profiles').upsert({
    id: uid,
    disclaimer_version_accepted: version,
    disclaimer_accepted_at: new Date().toISOString(),
  });
}

/**
 * Blocking first-run / version-bump disclaimer. Must accept before using the app.
 */
export function DisclaimerGate({ children }: { children: ReactNode }) {
  const colors = useThemeColors();
  const user = useAuthStore((s) => s.user);
  const ready = useAuthStore((s) => s.ready);
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);

  const acceptance = useQuery({
    queryKey: ['disclaimer', user?.id ?? 'anon', DISCLAIMER_VERSION],
    enabled: ready,
    queryFn: async () => {
      const local = await readLocalAccepted();
      const remote = user ? await readRemoteAccepted() : null;
      const accepted =
        local === DISCLAIMER_VERSION || remote === DISCLAIMER_VERSION ? DISCLAIMER_VERSION : null;
      return { accepted };
    },
  });

  // If signed in and only local accepted, sync to profile
  useEffect(() => {
    if (!user || !acceptance.data) return;
    if (acceptance.data.accepted !== DISCLAIMER_VERSION) return;
    void writeRemoteAccepted(DISCLAIMER_VERSION);
  }, [user, acceptance.data]);

  const needsAccept =
    ready && acceptance.isSuccess && acceptance.data.accepted !== DISCLAIMER_VERSION;

  return (
    <>
      {children}
      <Modal visible={Boolean(needsAccept)} animationType="fade">
        <View style={[styles.wrap, { backgroundColor: colors.background }]}>
          <Text style={[styles.title, { color: colors.text }]}>Before you continue</Text>
          {DISCLAIMER_BULLETS.map((line) => (
            <Text key={line} style={[styles.bullet, { color: colors.text }]}>
              • {line}
            </Text>
          ))}
          <Text style={[styles.emergency, { color: colors.danger }]}>
            {NOT_FOR_EMERGENCIES_LINE}
          </Text>
          <Pressable
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel="I understand"
            style={[styles.btn, { backgroundColor: colors.tint, opacity: busy ? 0.7 : 1 }]}
            onPress={() => {
              setBusy(true);
              void (async () => {
                await writeLocalAccepted(DISCLAIMER_VERSION);
                await writeRemoteAccepted(DISCLAIMER_VERSION);
                await queryClient.invalidateQueries({ queryKey: ['disclaimer'] });
                await queryClient.invalidateQueries({ queryKey: ['disclaimer-local'] });
                setBusy(false);
              })();
            }}
          >
            <Text style={styles.btnText}>I understand</Text>
          </Pressable>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: 24, justifyContent: 'center', gap: 14 },
  title: { fontSize: 24, fontWeight: '800', marginBottom: 8 },
  bullet: { fontSize: 16, lineHeight: 24 },
  emergency: { fontSize: 16, fontWeight: '800', marginTop: 8 },
  btn: {
    minHeight: 52,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
  },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 17 },
});
