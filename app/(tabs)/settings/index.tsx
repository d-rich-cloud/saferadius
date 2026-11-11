import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Link } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { NOT_FOR_EMERGENCIES_LINE } from '@/constants/disclaimer';
import { useAuthStore } from '@/features/auth/authStore';
import { performSignOutHygiene } from '@/features/auth/signOutHygiene';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useRadiusStore } from '@/store/radiusStore';
import { useSettingsStore, type AppearanceMode } from '@/store/settingsStore';
import { flatStyle } from '@/theme/flatStyle';
import { useThemeColors } from '@/theme/useThemeColors';
import { RADIUS_OPTIONS } from '@/utils/radius';
import { isProductionLike } from '@/lib/appEnv';

const APPEARANCE: { id: AppearanceMode; label: string }[] = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'night', label: 'Night (high contrast)' },
];

export default function SettingsScreen() {
  const colors = useThemeColors();
  const queryClient = useQueryClient();
  const radiusId = useRadiusStore((state) => state.radiusId);
  const radiusMeters = useRadiusStore((state) => state.radiusMeters);
  const selected = RADIUS_OPTIONS.find((option) => option.id === radiusId);
  const user = useAuthStore((s) => s.user);
  const authReady = useAuthStore((s) => s.ready);
  const signOut = useAuthStore((s) => s.signOut);

  const appearance = useSettingsStore((s) => s.appearance);
  const setAppearance = useSettingsStore((s) => s.setAppearance);
  const keepAwake = useSettingsStore((s) => s.keepAwake);
  const setKeepAwake = useSettingsStore((s) => s.setKeepAwake);
  const showServiceMarkers = useSettingsStore((s) => s.showServiceMarkers);
  const setShowServiceMarkers = useSettingsStore((s) => s.setShowServiceMarkers);
  const stress300 = useSettingsStore((s) => s.stress300Markers);
  const setStress300 = useSettingsStore((s) => s.setStress300Markers);

  useEffect(() => {
    if (keepAwake) {
      void activateKeepAwakeAsync('saferadius-field');
    } else {
      deactivateKeepAwake('saferadius-field');
    }
  }, [keepAwake]);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={styles.container}
    >
      <Text style={[styles.title, { color: colors.text }]}>Settings</Text>
      <Text style={[styles.emergency, { color: colors.danger }]}>{NOT_FOR_EMERGENCIES_LINE}</Text>

      <Link href="/settings/teams" asChild>
        <Pressable
          style={flatStyle([styles.link, { backgroundColor: colors.tint }])}
          accessibilityRole="button"
        >
          <Text style={styles.linkText}>Teams</Text>
        </Pressable>
      </Link>

      <Link href="/settings/profile" asChild>
        <Pressable
          style={flatStyle([
            styles.link,
            { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 },
          ])}
          accessibilityRole="button"
        >
          <Text style={[styles.linkText, { color: colors.text }]}>Profile</Text>
        </Pressable>
      </Link>

      <Link href="/settings/notifications" asChild>
        <Pressable
          style={flatStyle([
            styles.link,
            { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 },
          ])}
          accessibilityRole="button"
        >
          <Text style={[styles.linkText, { color: colors.text }]}>Notifications</Text>
        </Pressable>
      </Link>

      <Link href="/settings/intel-sources" asChild>
        <Pressable
          style={flatStyle([styles.link, { backgroundColor: colors.tint }])}
          accessibilityRole="button"
        >
          <Text style={styles.linkText}>Intel Sources</Text>
        </Pressable>
      </Link>

      <Link href="/settings/privacy" asChild>
        <Pressable
          style={flatStyle([
            styles.link,
            { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 },
          ])}
        >
          <Text style={[styles.linkText, { color: colors.text }]}>Privacy Policy</Text>
        </Pressable>
      </Link>
      <Link href="/settings/terms" asChild>
        <Pressable
          style={flatStyle([
            styles.link,
            { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 },
          ])}
        >
          <Text style={[styles.linkText, { color: colors.text }]}>Terms of Use</Text>
        </Pressable>
      </Link>

      {!isProductionLike() && __DEV__ ? (
        <Link href="/debug-threats" asChild>
          <Pressable
            style={flatStyle([
              styles.link,
              { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 },
            ])}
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
        <Text style={[styles.cardTitle, { color: colors.text }]}>Appearance</Text>
        <View style={styles.rowWrap}>
          {APPEARANCE.map((opt) => (
            <Pressable
              key={opt.id}
              onPress={() => setAppearance(opt.id)}
              style={[
                styles.chip,
                {
                  backgroundColor: appearance === opt.id ? colors.tint : colors.background,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text
                style={{
                  color: appearance === opt.id ? '#fff' : colors.text,
                  fontWeight: '700',
                  fontSize: 13,
                }}
              >
                {opt.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Keep screen awake</Text>
            <Text style={[styles.cardBody, { color: colors.textSecondary }]}>
              Off by default. Useful for field monitoring.
            </Text>
          </View>
          <Switch value={keepAwake} onValueChange={setKeepAwake} />
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Show service markers</Text>
            <Text style={[styles.cardBody, { color: colors.textSecondary }]}>
              Hospitals, police, fire on the map (default on).
            </Text>
          </View>
          <Switch value={showServiceMarkers} onValueChange={setShowServiceMarkers} />
        </View>
      </View>

      {!isProductionLike() ? (
        <View
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>
                Stress: 300 map markers
              </Text>
              <Text style={[styles.cardBody, { color: colors.textSecondary }]}>
                Dev/preview only. Use Perf Monitor on Android to check fps.
              </Text>
            </View>
            <Switch value={stress300} onValueChange={setStress300} />
          </View>
        </View>
      ) : null}

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Account</Text>
        {!isSupabaseConfigured() ? (
          <Text style={[styles.cardBody, { color: colors.textSecondary }]}>
            Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to enable sign-in.
          </Text>
        ) : !authReady ? null : user ? (
          <>
            <Text style={[styles.cardBody, { color: colors.textSecondary }]}>{user.email}</Text>
            <Pressable
              onPress={() => {
                void (async () => {
                  await performSignOutHygiene(queryClient);
                  await signOut();
                })();
              }}
            >
              <Text style={{ color: colors.tint, fontWeight: '700', marginTop: 8 }}>Sign out</Text>
            </Pressable>
            <Link href="/settings/zeroize" asChild>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear app data on this phone"
              >
                <Text style={{ color: colors.danger, fontWeight: '700', marginTop: 12 }}>
                  Clear app data on this phone
                </Text>
              </Pressable>
            </Link>
            <Link href="/settings/delete-account" asChild>
              <Pressable>
                <Text style={{ color: colors.danger, fontWeight: '700', marginTop: 12 }}>
                  Delete account
                </Text>
              </Pressable>
            </Link>
          </>
        ) : (
          <Link href="/settings/sign-in" asChild>
            <Pressable>
              <Text style={{ color: colors.tint, fontWeight: '700' }}>Sign in</Text>
            </Pressable>
          </Link>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 14, paddingBottom: 40 },
  title: { fontSize: 28, fontWeight: '800' },
  emergency: { fontSize: 14, fontWeight: '800' },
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
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
