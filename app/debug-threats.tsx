import { Redirect, Stack } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useUserLocation } from '@/features/location/useUserLocation';
import { useThreats } from '@/features/threats';
import { useRadiusStore } from '@/store/radiusStore';
import { useThemeColors } from '@/theme/useThemeColors';
import { formatTimeAgo } from '@/utils/time';

/**
 * Temporary Milestone 3 verification screen. Hidden outside __DEV__.
 */
export default function DebugThreatsScreen() {
  if (!__DEV__) {
    return <Redirect href="/" />;
  }

  return <DebugThreatsContent />;
}

function DebugThreatsContent() {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const radiusMeters = useRadiusStore((state) => state.radiusMeters);
  const radiusId = useRadiusStore((state) => state.radiusId);
  const { location, permission } = useUserLocation();

  const threats = useThreats({
    lat: location?.latitude,
    lng: location?.longitude,
    radiusMeters,
  });

  return (
    <>
      <Stack.Screen options={{ title: 'Debug Threats' }} />
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.background }}
        contentContainerStyle={{
          padding: 16,
          paddingBottom: insets.bottom + 24,
          gap: 12,
        }}
      >
        <Text style={[styles.heading, { color: colors.text }]}>Threat data layer</Text>
        <Text style={{ color: colors.textSecondary }}>
          Radius: {radiusId} ({radiusMeters} m) · Permission: {permission}
        </Text>
        <Text style={{ color: colors.textSecondary }}>
          Freshness: {threats.freshness}
          {threats.isOfflineCache ? ' · OFFLINE CACHE' : ''}
        </Text>
        <Text style={{ color: colors.textSecondary }}>
          Newest incident:{' '}
          {threats.newestIncidentAt
            ? `${threats.newestIncidentAt} (${formatTimeAgo(threats.newestIncidentAt)})`
            : '—'}
        </Text>
        <Text style={{ color: colors.textSecondary }}>Fetched at: {threats.fetchedAt || '—'}</Text>

        <Pressable
          onPress={threats.refetch}
          style={[styles.button, { backgroundColor: colors.tint }]}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>Refetch</Text>
        </Pressable>

        {(threats.isLoading || threats.isFetching) && (
          <View style={styles.row}>
            <ActivityIndicator color={colors.tint} />
            <Text style={{ color: colors.textSecondary }}>Loading threats…</Text>
          </View>
        )}

        {threats.isError ? (
          <Text style={{ color: colors.danger }}>Query error — check offline cache / network.</Text>
        ) : null}

        <Text style={[styles.subheading, { color: colors.text }]}>Providers</Text>
        {threats.providerResults.length === 0 ? (
          <Text style={{ color: colors.textSecondary }}>No provider results yet.</Text>
        ) : (
          threats.providerResults.map((result) => (
            <View
              key={result.providerId}
              style={[styles.card, { borderColor: colors.border, backgroundColor: colors.surface }]}
            >
              <Text style={{ color: colors.text, fontWeight: '700' }}>{result.providerId}</Text>
              <Text style={{ color: colors.textSecondary }}>
                status={result.status} · incidents={result.incidents.length}
              </Text>
              <Text style={{ color: colors.textSecondary }}>
                newestRecordAt={result.newestRecordAt ?? '—'}
              </Text>
              {result.error ? (
                <Text style={{ color: colors.danger }}>error={result.error}</Text>
              ) : null}
            </View>
          ))
        )}

        <Text style={[styles.subheading, { color: colors.text }]}>
          Incidents ({threats.incidents.length})
        </Text>
        {threats.incidents.map((incident) => (
          <View
            key={incident.id}
            style={[styles.card, { borderColor: colors.border, backgroundColor: colors.surface }]}
          >
            <Text style={{ color: colors.text, fontWeight: '700' }}>
              {incident.type} · sev {incident.severity} · {incident.category}
            </Text>
            <Text style={{ color: colors.textSecondary }}>
              {formatTimeAgo(incident.occurredAt)} ·{' '}
              {incident.distanceMeters != null ? `${Math.round(incident.distanceMeters)} m` : 'n/a'}{' '}
              · {incident.source}
            </Text>
            <Text style={{ color: colors.textSecondary }}>{incident.description}</Text>
          </View>
        ))}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 22, fontWeight: '800' },
  subheading: { fontSize: 17, fontWeight: '700', marginTop: 8 },
  card: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  button: {
    minHeight: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { color: '#fff', fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
