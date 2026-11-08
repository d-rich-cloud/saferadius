import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useAuthStore } from '@/features/auth/authStore';
import { performSignOutHygiene } from '@/features/auth/signOutHygiene';
import { deleteAccountRemote } from '@/features/privacy/deleteAccount';
import { ACCOUNT_DELETION_CHAT_POLICY } from '@/constants/deletion';
import { flatStyle } from '@/theme/flatStyle';
import { useThemeColors } from '@/theme/useThemeColors';

export default function DeleteAccountScreen() {
  const colors = useThemeColors();
  const router = useRouter();
  const queryClient = useQueryClient();
  const signOut = useAuthStore((s) => s.signOut);
  const [confirm, setConfirm] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const signIn = useAuthStore((s) => s.signIn);
  const user = useAuthStore((s) => s.user);

  return (
    <View style={flatStyle([styles.wrap, { backgroundColor: colors.background }])}>
      <Text style={[styles.title, { color: colors.danger }]}>Delete account</Text>
      <Text style={{ color: colors.text, lineHeight: 22 }}>
        This permanently deletes your profile, avatar, memberships, team reports you filed, live
        location row, push tokens, and notification settings. Sole-owned teams (no other members)
        are deleted. If you own a team with other members, transfer ownership first.
      </Text>
      <Text style={{ color: colors.textSecondary, lineHeight: 22 }}>
        Chat messages: policy = {ACCOUNT_DELETION_CHAT_POLICY} (kept in team history as “Deleted
        user”; not hard-deleted).
      </Text>
      <Text style={{ color: colors.textSecondary }}>
        Re-authenticate with your password, then type DELETE to confirm.
      </Text>
      <TextInput
        secureTextEntry
        value={password}
        onChangeText={setPassword}
        placeholder="Password"
        placeholderTextColor={colors.textSecondary}
        style={[styles.input, { borderColor: colors.border, color: colors.text }]}
      />
      <TextInput
        value={confirm}
        onChangeText={setConfirm}
        autoCapitalize="characters"
        placeholder="Type DELETE"
        placeholderTextColor={colors.textSecondary}
        style={[styles.input, { borderColor: colors.border, color: colors.text }]}
      />
      {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
      <Pressable
        disabled={busy}
        style={[styles.btn, { backgroundColor: colors.danger, opacity: busy ? 0.7 : 1 }]}
        onPress={() => {
          setBusy(true);
          setError(null);
          void (async () => {
            try {
              if (!user?.email) throw new Error('Not signed in');
              await signIn(user.email, password);
              const result = await deleteAccountRemote(confirm.trim());
              if (!result.ok) {
                setError(result.error);
                return;
              }
              await performSignOutHygiene(queryClient);
              await signOut();
              router.replace('/settings/sign-in');
            } catch (e) {
              setError(e instanceof Error ? e.message : 'Deletion failed');
            } finally {
              setBusy(false);
            }
          })();
        }}
      >
        <Text style={styles.btnText}>Delete my account</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: 20, gap: 12 },
  title: { fontSize: 24, fontWeight: '800' },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    minHeight: 48,
    paddingHorizontal: 12,
  },
  btn: {
    minHeight: 52,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { color: '#fff', fontWeight: '800' },
});
