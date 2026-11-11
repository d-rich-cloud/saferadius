import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Keyboard,
  type KeyboardEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useAuthStore } from '@/features/auth/authStore';
import { performSignOutHygiene } from '@/features/auth/signOutHygiene';
import {
  SIGNED_OUT_DELETE_MESSAGE,
  deleteAccountRemote,
  resolveDeleteAccountEmail,
} from '@/features/privacy/deleteAccount';
import { ACCOUNT_DELETION_CHAT_POLICY } from '@/constants/deletion';
import { flatStyle } from '@/theme/flatStyle';
import { useThemeColors } from '@/theme/useThemeColors';

export default function DeleteAccountScreen() {
  const colors = useThemeColors();
  const router = useRouter();
  const queryClient = useQueryClient();
  const signOut = useAuthStore((s) => s.signOut);
  const signIn = useAuthStore((s) => s.signIn);
  const [confirm, setConfirm] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [keyboardInset, setKeyboardInset] = useState(0);

  useEffect(() => {
    const show = (event: KeyboardEvent) => {
      setKeyboardInset(event.endCoordinates?.height ?? 0);
    };
    const hide = () => setKeyboardInset(0);
    const subscriptions = [
      Keyboard.addListener('keyboardWillShow', show),
      Keyboard.addListener('keyboardDidShow', show),
      Keyboard.addListener('keyboardWillHide', hide),
      Keyboard.addListener('keyboardDidHide', hide),
    ];
    return () => {
      for (const subscription of subscriptions) subscription.remove();
    };
  }, []);

  return (
    <View style={[styles.flex, { paddingBottom: keyboardInset }]}>
      <ScrollView
        style={styles.flex}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={flatStyle([styles.wrap, { backgroundColor: colors.background }])}
      >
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
          autoCorrect={false}
          spellCheck={false}
          placeholder="Password"
          placeholderTextColor={colors.textSecondary}
          accessibilityLabel="Password"
          style={[styles.input, { borderColor: colors.border, color: colors.text }]}
        />
        <TextInput
          value={confirm}
          onChangeText={setConfirm}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          spellCheck={false}
          textContentType="none"
          placeholder="Type DELETE"
          placeholderTextColor={colors.textSecondary}
          accessibilityLabel="Type DELETE to confirm"
          style={[styles.input, { borderColor: colors.border, color: colors.text }]}
        />
        {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
        {status ? <Text style={{ color: colors.text, lineHeight: 22 }}>{status}</Text> : null}
      </ScrollView>
      <View style={[styles.actions, { backgroundColor: colors.background }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel account deletion"
          onPress={() => router.back()}
        >
          <Text style={{ color: colors.tint, fontWeight: '700' }}>Cancel</Text>
        </Pressable>
        {status ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Continue after account deletion"
            style={[styles.btn, { backgroundColor: colors.tint }]}
            onPress={() => router.replace('/settings/sign-in')}
          >
            <Text style={styles.btnText}>Continue</Text>
          </Pressable>
        ) : (
          <Pressable
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel="Delete my account"
            style={[styles.btn, { backgroundColor: colors.danger, opacity: busy ? 0.7 : 1 }]}
            onPress={() => {
              Keyboard.dismiss();
              setBusy(true);
              setError(null);
              void (async () => {
                try {
                  if (confirm.trim() !== 'DELETE') {
                    setError('Type DELETE to confirm.');
                    return;
                  }
                  const email = await resolveDeleteAccountEmail();
                  if (!email) {
                    setError(SIGNED_OUT_DELETE_MESSAGE);
                    return;
                  }
                  await signIn(email, password);
                  const result = await deleteAccountRemote(confirm.trim());
                  if (!result.ok) {
                    setError(result.error);
                    return;
                  }
                  await performSignOutHygiene(queryClient);
                  await signOut();
                  setStatus('Account deleted.');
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
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { padding: 20, gap: 12, paddingBottom: 12 },
  actions: { paddingHorizontal: 20, paddingBottom: 20, gap: 12 },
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
