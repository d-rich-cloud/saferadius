import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { EmptyState } from '@/features/map/filterIncidents';
import { bostonMapDataAsOfNote } from '@/features/threats/bostonAsOf';
import {
  TIME_WINDOW_OPTIONS,
  useMapFilterStore,
  type TimeWindowHours,
} from '@/store/mapFilterStore';
import { colorForIncident, labelForKind, SOURCE_STYLES } from '@/theme/sourceStyles';
import { useThemeColors } from '@/theme/useThemeColors';
import type {
  ThreatCategory,
  ThreatIncident,
  ThreatSeverity,
  ThreatSourceKind,
} from '@/types/threat';
import { formatTimeAgo } from '@/utils/time';

type Props = {
  incidents: ThreatIncident[];
  kindCounts: { official: number; realtime_intel: number; team: number };
  emptyState: EmptyState | null;
  refreshing: boolean;
  onRefresh: () => void;
  onSelect: (incident: ThreatIncident) => void;
  peekOnly?: boolean;
  sourceFreshness?: { providerId: string; newestRecordAt?: string }[];
};

const KINDS: ThreatSourceKind[] = ['official', 'realtime_intel', 'team'];
const CATS: ThreatCategory[] = ['violent', 'property', 'disorder', 'other'];

export function ThreatsListPanel({
  incidents,
  kindCounts,
  emptyState,
  refreshing,
  onRefresh,
  onSelect,
  peekOnly,
  sourceFreshness,
}: Props) {
  const colors = useThemeColors();
  const bostonAsOf = bostonMapDataAsOfNote(incidents, sourceFreshness);
  const sortMode = useMapFilterStore((s) => s.sortMode);
  const setSortMode = useMapFilterStore((s) => s.setSortMode);
  const kinds = useMapFilterStore((s) => s.kinds);
  const toggleKind = useMapFilterStore((s) => s.toggleKind);
  const categories = useMapFilterStore((s) => s.categories);
  const toggleCategory = useMapFilterStore((s) => s.toggleCategory);
  const timeWindowHours = useMapFilterStore((s) => s.timeWindowHours);
  const setTimeWindowHours = useMapFilterStore((s) => s.setTimeWindowHours);
  const minSeverity = useMapFilterStore((s) => s.minSeverity);
  const setMinSeverity = useMapFilterStore((s) => s.setMinSeverity);

  if (peekOnly) {
    return (
      <Text style={{ color: colors.text, fontWeight: '700' }}>
        {kindCounts.official} official · {kindCounts.realtime_intel} real-time · {kindCounts.team}{' '}
        team
      </Text>
    );
  }

  return (
    <ScrollView
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      contentContainerStyle={{ gap: 10, paddingBottom: 24 }}
    >
      {bostonAsOf ? (
        <Text style={{ color: colors.textSecondary, fontSize: 13 }}>{bostonAsOf}</Text>
      ) : null}

      <View style={styles.rowWrap}>
        <ToggleChip
          label="Recency"
          selected={sortMode === 'recency'}
          onPress={() => setSortMode('recency')}
        />
        <ToggleChip
          label="Distance"
          selected={sortMode === 'distance'}
          onPress={() => setSortMode('distance')}
        />
      </View>

      <Text style={[styles.filterLabel, { color: colors.textSecondary }]}>Source</Text>
      <View style={styles.rowWrap}>
        {KINDS.map((k) => (
          <ToggleChip
            key={k}
            label={SOURCE_STYLES[k].shortLabel}
            selected={kinds.includes(k)}
            onPress={() => toggleKind(k)}
          />
        ))}
      </View>

      <Text style={[styles.filterLabel, { color: colors.textSecondary }]}>Category</Text>
      <View style={styles.rowWrap}>
        {CATS.map((c) => (
          <ToggleChip
            key={c}
            label={c}
            selected={categories.includes(c)}
            onPress={() => toggleCategory(c)}
          />
        ))}
      </View>

      <Text style={[styles.filterLabel, { color: colors.textSecondary }]}>Time window</Text>
      <View style={styles.rowWrap}>
        <ToggleChip
          label="Default"
          selected={timeWindowHours == null}
          onPress={() => setTimeWindowHours(null)}
        />
        {TIME_WINDOW_OPTIONS.map((opt) => (
          <ToggleChip
            key={opt.hours}
            label={opt.label}
            selected={timeWindowHours === opt.hours}
            onPress={() => setTimeWindowHours(opt.hours as TimeWindowHours)}
          />
        ))}
      </View>

      <Text style={[styles.filterLabel, { color: colors.textSecondary }]}>Min severity</Text>
      <View style={styles.rowWrap}>
        {([1, 2, 3, 4, 5] as ThreatSeverity[]).map((s) => (
          <ToggleChip
            key={s}
            label={`${s}+`}
            selected={minSeverity === s}
            onPress={() => setMinSeverity(s)}
          />
        ))}
      </View>

      {emptyState ? (
        <View style={[styles.empty, { borderColor: colors.border }]}>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>{emptyState.title}</Text>
          <Text style={{ color: colors.textSecondary }}>{emptyState.suggestion}</Text>
        </View>
      ) : (
        incidents.map((incident) => {
          const color = colorForIncident(incident.kind, incident.severity);
          const distance =
            incident.distanceMeters != null
              ? incident.distanceMeters < 1000
                ? `${Math.round(incident.distanceMeters)} m`
                : `${(incident.distanceMeters / 1000).toFixed(1)} km`
              : '—';
          const a11y = `${incident.type}, ${labelForKind(incident.kind)}, ${distance}, ${formatTimeAgo(incident.occurredAt)}`;
          return (
            <Pressable
              key={incident.id}
              onPress={() => onSelect(incident)}
              accessibilityRole="button"
              accessibilityLabel={a11y}
              style={[
                styles.row,
                { borderColor: colors.border, backgroundColor: colors.background },
              ]}
            >
              <View style={[styles.icon, { backgroundColor: color }]} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.rowTitle, { color: colors.text }]} numberOfLines={1}>
                  {incident.type}
                </Text>
                <Text style={{ color: colors.textSecondary, fontSize: 13 }} numberOfLines={2}>
                  {incident.description}
                </Text>
                <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                  {distance} · {formatTimeAgo(incident.occurredAt)} · {labelForKind(incident.kind)}
                </Text>
              </View>
            </Pressable>
          );
        })
      )}
    </ScrollView>
  );
}

function ToggleChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const colors = useThemeColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[
        styles.chip,
        {
          backgroundColor: selected ? colors.tint : colors.background,
          borderColor: colors.border,
        },
      ]}
    >
      <Text style={{ color: selected ? '#fff' : colors.text, fontWeight: '600', fontSize: 13 }}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  filterLabel: { fontSize: 12, fontWeight: '700', marginTop: 4 },
  chip: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: { borderWidth: 1, borderRadius: 12, padding: 14, gap: 6 },
  emptyTitle: { fontWeight: '800', fontSize: 15 },
  row: {
    flexDirection: 'row',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    minHeight: 48,
    alignItems: 'flex-start',
  },
  icon: { width: 14, height: 14, borderRadius: 4, marginTop: 4 },
  rowTitle: { fontWeight: '800', fontSize: 15 },
});
