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
import {
  createTeamReport,
  type TeamReportCategory,
} from '@/features/threats/providers/teamReportsProvider';
import { useRadiusStore } from '@/store/radiusStore';
import { useTeamStore } from '@/store/teamStore';
import { SourceLegend } from '@/theme/SourceLegend';
import { colorForIncident, labelForKind } from '@/theme/sourceStyles';
import { useThemeColors } from '@/theme/useThemeColors';
import { formatTimeAgo } from '@/utils/time';
import type { ThreatSeverity } from '@/types/threat';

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

  const [note, setNote] = useState('');
  const [category, setCategory] = useState<TeamReportCategory>('suspicious');
  const [severity, setSeverity] = useState<ThreatSeverity>(3);
  const [formError, setFormError] = useState<string | null>(null);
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

        <Text style={[styles.subheading, { color: colors.text }]}>Add team report</Text>
        <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
          Category: {category} · Severity: {severity}
        </Text>
        <View style={styles.rowWrap}>
          {(['threat', 'suspicious', 'medical', 'hazard', 'all-clear', 'other'] as const).map(
            (c) => (
              <Pressable
                key={c}
                onPress={() => setCategory(c)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: category === c ? colors.tint : colors.surface,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text style={{ color: category === c ? '#fff' : colors.text, fontSize: 12 }}>
                  {c}
                </Text>
              </Pressable>
            ),
          )}
        </View>
        <View style={styles.rowWrap}>
          {([1, 2, 3, 4, 5] as ThreatSeverity[]).map((s) => (
            <Pressable
              key={s}
              onPress={() => setSeverity(s)}
              style={[
                styles.chip,
                {
                  backgroundColor: severity === s ? colors.tint : colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={{ color: severity === s ? '#fff' : colors.text }}>{s}</Text>
            </Pressable>
          ))}
        </View>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="Note (max 500)"
          placeholderTextColor={colors.textSecondary}
          maxLength={500}
          style={[styles.input, { borderColor: colors.border, color: colors.text, minHeight: 72 }]}
          multiline
        />
        {formError ? <Text style={{ color: colors.danger }}>{formError}</Text> : null}
        <Pressable
          onPress={() => {
            setFormError(null);
            if (!teamId) {
              setFormError('Set an active team id first.');
              return;
            }
            if (!location) {
              setFormError('Location required.');
              return;
            }
            void createTeamReport({
              teamId,
              category,
              severity,
              note,
              latitude: location.latitude,
              longitude: location.longitude,
            })
              .then(() => {
                setNote('');
                threats.refetch();
              })
              .catch((err: unknown) => {
                setFormError(err instanceof Error ? err.message : 'Failed to create report');
              });
          }}
          style={[styles.button, { backgroundColor: '#1E88E5' }]}
        >
          <Text style={styles.buttonText}>Submit team report at GPS</Text>
        </Pressable>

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
