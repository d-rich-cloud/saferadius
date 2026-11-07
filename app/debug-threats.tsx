import { Redirect, Stack } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useUserLocation } from '@/features/location/useUserLocation';
import { useThreats } from '@/features/threats';
import { useRadiusStore } from '@/store/radiusStore';
import { useTeamStore } from '@/store/teamStore';
import { SourceLegend } from '@/theme/SourceLegend';
import { colorForIncident, labelForKind } from '@/theme/sourceStyles';
import { useThemeColors } from '@/theme/useThemeColors';
import { formatTimeAgo } from '@/utils/time';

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
  const teamId = useTeamStore((s) => s.activeTeamId);
  const setActiveTeamId = useTeamStore((s) => s.setActiveTeamId);
  const { location, permission } = useUserLocation();
  const threats = useThreats({
    lat: location?.latitude,
    lng: location?.longitude,
    radiusMeters,
  });

  const [teamIdDraft, setTeamIdDraft] = useState(teamId ?? '');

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
        <Text style={[styles.heading, { color: colors.text }]}>Threat data layer (3B)</Text>
        <Text style={{ color: colors.textSecondary }}>
          Radius: {radiusId} ({radiusMeters} m) · Permission: {permission}
        </Text>
        <Text style={{ color: colors.textSecondary }}>
          Overall freshness: {threats.freshness}
          {threats.isOfflineCache ? ' · OFFLINE CACHE' : ''}
        </Text>
        <Text style={{ color: colors.textSecondary }}>
          Counts — official {threats.kindCounts.official} · realtime{' '}
          {threats.kindCounts.realtime_intel} · team {threats.kindCounts.team}
        </Text>

        <SourceLegend compact />

        <Text style={[styles.subheading, { color: colors.text }]}>Freshness by source</Text>
        {threats.sourceFreshness.map((row) => (
          <Text key={row.providerId} style={{ color: colors.textSecondary, fontSize: 13 }}>
            {row.displayName}: {row.newestRecordAt ? formatTimeAgo(row.newestRecordAt) : row.status}
            {row.error ? ` (${row.error})` : ''}
          </Text>
        ))}

        <Pressable
          onPress={threats.refetch}
          style={[styles.button, { backgroundColor: colors.tint }]}
        >
          <Text style={styles.buttonText}>Refetch</Text>
        </Pressable>

        {(threats.isLoading || threats.isFetching) && (
          <View style={styles.row}>
            <ActivityIndicator color={colors.tint} />
            <Text style={{ color: colors.textSecondary }}>Loading threats…</Text>
          </View>
        )}

        <Text style={[styles.subheading, { color: colors.text }]}>Active team id</Text>
        <TextInput
          value={teamIdDraft}
          onChangeText={setTeamIdDraft}
          placeholder="Paste team UUID"
          placeholderTextColor={colors.textSecondary}
          style={[styles.input, { borderColor: colors.border, color: colors.text }]}
        />
        <Pressable
          onPress={() => setActiveTeamId(teamIdDraft.trim() || null)}
          style={[
            styles.button,
            { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 },
          ]}
        >
          <Text style={[styles.buttonText, { color: colors.text }]}>Save team id</Text>
        </Pressable>

        <Text style={[styles.subheading, { color: colors.text }]}>Team report form</Text>
        <Text style={{ color: colors.textSecondary, lineHeight: 20 }}>
          The create-report form moved to the main map: long-press the map to drop a team report at
          that spot (category, severity, note). This debug screen stays{' '}
          {__DEV__ ? 'dev-only' : 'hidden'}.
        </Text>

        <Text style={[styles.subheading, { color: colors.text }]}>
          Incidents ({threats.incidents.length})
        </Text>
        {threats.incidents.map((incident) => (
          <View
            key={incident.id}
            style={[styles.card, { borderColor: colors.border, backgroundColor: colors.surface }]}
          >
            <View style={styles.row}>
              <View
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: incident.kind === 'official' ? 99 : 2,
                  backgroundColor: colorForIncident(incident.kind, incident.severity),
                  transform: [{ rotate: incident.kind === 'realtime_intel' ? '45deg' : '0deg' }],
                }}
              />
              <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                {labelForKind(incident.kind)}
              </Text>
            </View>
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
  card: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 4 },
  button: {
    minHeight: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { color: '#fff', fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
});
