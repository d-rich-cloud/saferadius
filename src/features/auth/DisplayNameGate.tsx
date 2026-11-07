import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useAuthStore } from '@/features/auth/authStore';
import { fetchMyProfile, upsertDisplayName } from '@/features/teams/api';
import { displayNameSchema } from '@/features/teams/validators';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useThemeColors } from '@/theme/useThemeColors';

/**
 * Blocks the app until the signed-in user has a display_name (1–40 chars).
 */
export function DisplayNameGate({ children }: { children: ReactNode }) {
  const colors = useThemeColors();
  const user = useAuthStore((s) => s.user);
  const ready = useAuthStore((s) => s.ready);
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const profileQuery = useQuery({
    queryKey: ['my-profile', user?.id],
    enabled: ready && Boolean(user) && isSupabaseConfigured(),
    queryFn: fetchMyProfile,
  });

  const needsName =
    Boolean(user) &&
    isSupabaseConfigured() &&
    profileQuery.isSuccess &&
    !(profileQuery.data?.display_name && profileQuery.data.display_name.trim().length >= 1);

  return (
    <>
      {children}
      <Modal visible={needsName} animationType="slide">
        <View style={[styles.wrap, { backgroundColor: colors.background }]}>
          <Text style={[styles.title, { color: colors.text }]}>Choose a display name</Text>
          <Text style={{ color: colors.textSecondary, lineHeight: 22 }}>
            Your team sees this name on reports, chat, and the map. 1–40 characters.
          </Text>
          <TextInput
            value={name}
            onChangeText={setName}
            maxLength={40}
            autoFocus
            placeholder="Display name"
            placeholderTextColor={colors.textSecondary}
            style={[styles.input, { borderColor: colors.border, color: colors.text }]}
          />
          {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
          <Pressable
            style={[styles.btn, { backgroundColor: colors.tint }]}
            onPress={() => {
              setError(null);
              try {
                const parsed = displayNameSchema.parse(name);
                void upsertDisplayName(parsed)
                  .then(() => queryClient.invalidateQueries({ queryKey: ['my-profile'] }))
                  .catch((e: unknown) =>
                    setError(e instanceof Error ? e.message : 'Could not save'),
                  );
              } catch (e) {
                setError(e instanceof Error ? e.message : 'Invalid name');
              }
            }}
          >
            <Text style={styles.btnText}>Continue</Text>
          </Pressable>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: 24, justifyContent: 'center', gap: 14 },
  title: { fontSize: 24, fontWeight: '800' },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    minHeight: 48,
    paddingHorizontal: 12,
  },
  btn: {
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
});
