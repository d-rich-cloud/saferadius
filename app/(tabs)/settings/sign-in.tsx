import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { getMagicLinkRedirectUrl, useAuthStore } from '@/features/auth/authStore';
import { isSupabaseConfigured } from '@/lib/supabase';
import { flatStyle } from '@/theme/flatStyle';
import { useThemeColors } from '@/theme/useThemeColors';

export default function SignInScreen() {
  const colors = useThemeColors();
  const signIn = useAuthStore((s) => s.signIn);
  const signUp = useAuthStore((s) => s.signUp);
  const signInWithMagicLink = useAuthStore((s) => s.signInWithMagicLink);
  const error = useAuthStore((s) => s.error);
  const magicLinkSent = useAuthStore((s) => s.magicLinkSent);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  const leaveAfterSession = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  if (!isSupabaseConfigured()) {
    return (
      <View style={flatStyle([styles.wrap, { backgroundColor: colors.background }])}>
        <Text style={{ color: colors.text }}>Supabase is not configured.</Text>
      </View>
    );
  }

  return (
    <View style={flatStyle([styles.wrap, { backgroundColor: colors.background }])}>
      <Text style={[styles.title, { color: colors.text }]}>Sign in</Text>
      <Text style={{ color: colors.textSecondary, marginBottom: 8 }}>
        Create an account with a password, or send a magic link to an existing account. A magic link
        does not set a password. Required for teams, intel proxy, and push.
      </Text>
      <TextInput
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        accessibilityLabel="Email"
        placeholder="Email"
        placeholderTextColor={colors.textSecondary}
        value={email}
        onChangeText={setEmail}
        style={[styles.input, { borderColor: colors.border, color: colors.text }]}
      />
      <TextInput
        secureTextEntry
        autoCorrect={false}
        accessibilityLabel="Password"
        placeholder="Password (for email sign-in)"
        placeholderTextColor={colors.textSecondary}
        value={password}
        onChangeText={setPassword}
        style={[styles.input, { borderColor: colors.border, color: colors.text }]}
      />
      {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
      {magicLinkSent ? (
        <Text style={{ color: colors.tint, fontWeight: '700' }}>
          Magic link sent — check your email. Redirect uses {getMagicLinkRedirectUrl()}
        </Text>
      ) : null}
      <Pressable
        disabled={busy}
        onPress={() => {
          setBusy(true);
          void signIn(email.trim(), password)
            .then(() => leaveAfterSession())
            .catch(() => undefined)
            .finally(() => setBusy(false));
        }}
        style={[styles.btn, { backgroundColor: colors.tint, opacity: busy ? 0.7 : 1 }]}
      >
        <Text style={styles.btnText}>Sign in with password</Text>
      </Pressable>
      <Pressable
        disabled={busy}
        onPress={() => {
          setBusy(true);
          void signInWithMagicLink(email.trim())
            .catch(() => undefined)
            .finally(() => setBusy(false));
        }}
        style={[styles.btn, { backgroundColor: colors.tint }]}
      >
        <Text style={styles.btnText}>Email me a magic link</Text>
      </Pressable>
      <Pressable
        disabled={busy}
        onPress={() => {
          setBusy(true);
          void signUp(email.trim(), password)
            .then(() => {
              if (useAuthStore.getState().session) leaveAfterSession();
            })
            .catch(() => undefined)
            .finally(() => setBusy(false));
        }}
        style={[styles.btn, { borderColor: colors.border, borderWidth: 1 }]}
      >
        <Text style={[styles.btnText, { color: colors.text }]}>Create account</Text>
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
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
});
