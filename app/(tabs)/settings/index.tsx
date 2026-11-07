import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuthStore } from '@/features/auth/authStore';
import { useRadiusStore } from '@/store/radiusStore';
import { useThemeColors } from '@/theme/useThemeColors';
import { RADIUS_OPTIONS } from '@/utils/radius';
import { isSupabaseConfigured } from '@/lib/supabase';

export default function SettingsScreen() {
  const colors = useThemeColors();
  const radiusId = useRadiusStore((state) => state.radiusId);
  const radiusMeters = useRadiusStore((state) => state.radiusMeters);
  const selected = RADIUS_OPTIONS.find((option) => option.id === radiusId);
  const user = useAuthStore((s) => s.user);
  const signOut = useAuthStore((s) => s.signOut);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.title, { color: colors.text }]}>Settings</Text>

      <Link href="/settings/intel-sources" asChild>
        <Pressable
          style={[styles.link, { backgroundColor: colors.tint }]}
          accessibilityRole="button"
        >
          <Text style={styles.linkText}>Intel Sources</Text>
        </Pressable>
      </Link>

      {__DEV__ ? (
        <Link href="/debug-threats" asChild>
          <Pressable
            style={[
              styles.link,
              { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 },
            ]}
            accessibilityRole="button"
          >
            <Text style={[styles.linkText, { color: colors.text }]}>Threat debug screen</Text>
          </Pressable>
        </Link>
      ) : null}

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Saved search radius</Text>
        <Text style={[styles.cardBody, { color: colors.textSecondary }]}>
          {selected?.label ?? radiusId} ({radiusMeters} m)
        </Text>
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Account</Text>
        {!isSupabaseConfigured() ? (
          <Text style={[styles.cardBody, { color: colors.textSecondary }]}>
            Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to enable sign-in for the
            intel proxy.
          </Text>
        ) : user ? (
          <>
            <Text style={[styles.cardBody, { color: colors.textSecondary }]}>{user.email}</Text>
            <Pressable onPress={() => void signOut()} accessibilityRole="button">
              <Text style={{ color: colors.tint, fontWeight: '700', marginTop: 8 }}>Sign out</Text>
            </Pressable>
          </>
        ) : (
          <Link href="/settings/sign-in" asChild>
            <Pressable accessibilityRole="button">
              <Text style={{ color: colors.tint, fontWeight: '700' }}>Sign in</Text>
            </Pressable>
          </Link>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, gap: 14 },
  title: { fontSize: 28, fontWeight: '800' },
  link: {
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  linkText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  card: { borderWidth: 1, borderRadius: 14, padding: 16, gap: 6 },
  cardTitle: { fontSize: 17, fontWeight: '700' },
  cardBody: { fontSize: 15, lineHeight: 22 },
});
