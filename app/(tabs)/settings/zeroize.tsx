import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  ZEROIZE_PHRASE,
  describeZeroizeResult,
  zeroizeAppData,
} from '@/features/privacy/zeroizeAppData';
import { flatStyle } from '@/theme/flatStyle';
import { useThemeColors } from '@/theme/useThemeColors';

export default function ZeroizeScreen() {
  const colors = useThemeColors();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [confirm, setConfirm] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ready = confirm.trim() === ZEROIZE_PHRASE && !busy && !status;

  return (
    <View style={flatStyle([styles.wrap, { backgroundColor: colors.background }])}>
      <Text style={[styles.title, { color: colors.danger }]}>Clear app data on this phone</Text>
      <Text style={{ color: colors.text, lineHeight: 22 }}>
        This clears SafeRadius data stored on this phone and signs you out. That includes the
        sign-in session, team selection, location sharing, map filters, search radius, disclaimer
        acknowledgement, cached threats, and the unsent chat draft.
      </Text>
      <Text style={{ color: colors.text, lineHeight: 22 }}>
        It does not delete your account, your teams, or chat history stored for the team. It cannot
        erase the phone, other apps, or photos. A teammate can block one registered phone on the
        server, but that phone clears SafeRadius data only if this app is opened and can reach the
        server. A phone that is off, force-quit, uninstalled, or disconnected is not cleared.
      </Text>
      <Text style={{ color: colors.textSecondary, lineHeight: 22 }}>
        Type {ZEROIZE_PHRASE}, then press the button. Cancel leaves everything in place.
      </Text>
      <TextInput
        value={confirm}
        onChangeText={setConfirm}
        autoCapitalize="characters"
        autoCorrect={false}
        editable={!status}
        placeholder={`Type ${ZEROIZE_PHRASE}`}
        placeholderTextColor={colors.textSecondary}
        accessibilityLabel={`Type ${ZEROIZE_PHRASE} to confirm`}
        style={[styles.input, { borderColor: colors.border, color: colors.text }]}
      />
      {status ? <Text style={{ color: colors.text, lineHeight: 22 }}>{status}</Text> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Cancel clearing app data"
        onPress={() => router.back()}
      >
        <Text style={{ color: colors.tint, fontWeight: '700' }}>Cancel</Text>
      </Pressable>
      {status ? (
        <Pressable
          accessibilityRole="button"
          style={[styles.btn, { backgroundColor: colors.tint }]}
          onPress={() => router.replace('/settings/sign-in')}
        >
          <Text style={styles.btnText}>Continue</Text>
        </Pressable>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear app data on this phone"
          accessibilityState={{ disabled: !ready }}
          disabled={!ready}
          style={[styles.btn, { backgroundColor: colors.danger, opacity: ready ? 1 : 0.45 }]}
          onPress={() => {
            if (confirm.trim() !== ZEROIZE_PHRASE || busy) return;
            setBusy(true);
            void zeroizeAppData(queryClient)
              .then((result) => setStatus(describeZeroizeResult(result)))
              .catch(() =>
                setStatus(
                  'Local cleanup failed before it finished. Stop using this phone for SafeRadius and sign out if you still can. Nothing on the server was deleted from here.',
                ),
              )
              .finally(() => setBusy(false));
          }}
        >
          <Text style={styles.btnText}>{busy ? 'Clearing…' : 'Clear app data on this phone'}</Text>
        </Pressable>
      )}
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
  btnText: { color: '#fff', fontWeight: '800', textAlign: 'center' },
});
