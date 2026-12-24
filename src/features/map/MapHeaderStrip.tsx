import { Pressable, StyleSheet, Text, View } from 'react-native';

import { RadiusSelector } from '@/features/map/RadiusSelector';
import { freshnessPillColor } from '@/features/map/filterIncidents';
import { bostonMapDataAsOfNote } from '@/features/threats/bostonAsOf';
import { useThemeColors } from '@/theme/useThemeColors';
import type { ThreatFreshness, ThreatQueryResult } from '@/types/threat';
import { formatTimeAgo } from '@/utils/time';

type Props = {
  freshness: ThreatFreshness;
  sourceFreshness: ThreatQueryResult['sourceFreshness'];
  isOfflineCache?: boolean;
  fetchedAt?: string;
  isDemo: boolean;
  onOpenFreshness: () => void;
  radiusId: import('@/utils/radius').RadiusOptionId;
  onRadiusChange: (id: import('@/utils/radius').RadiusOptionId) => void;
};

export function MapHeaderStrip({
  freshness,
  sourceFreshness,
  isOfflineCache,
  fetchedAt,
  isDemo,
  onOpenFreshness,
  radiusId,
  onRadiusChange,
}: Props) {
  const colors = useThemeColors();
  const pillTone = freshnessPillColor(freshness);
  const pillBg =
    pillTone === 'green'
      ? '#2E7D32'
      : pillTone === 'amber'
        ? '#F9A825'
        : pillTone === 'red'
          ? '#C62828'
          : '#78909C';

  const freshest = pickFreshestLabel(sourceFreshness, freshness);
  const bostonAsOf = bostonMapDataAsOfNote([], sourceFreshness);

  return (
    <View style={styles.wrap}>
      {isDemo ? (
        <View
          style={styles.demo}
          accessibilityRole="alert"
          accessibilityLabel="Demo data banner. Only mock data is active."
        >
          <Text style={styles.demoText}>DEMO DATA</Text>
        </View>
      ) : null}

      <View style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={{ flex: 1 }}>
          <RadiusSelector value={radiusId} onChange={onRadiusChange} />
        </View>
      </View>

      <View style={styles.pills}>
        <Pressable
          onPress={onOpenFreshness}
          accessibilityRole="button"
          accessibilityLabel={`Data freshness: ${freshest}`}
          style={[styles.pill, { backgroundColor: pillBg }]}
        >
          <Text style={styles.pillText} numberOfLines={1}>
            {freshest}
          </Text>
        </Pressable>

        {isOfflineCache ? (
          <View style={[styles.pill, { backgroundColor: '#455A64' }]}>
            <Text style={styles.pillText}>
              Offline
              {fetchedAt ? ` · ${formatTimeAgo(fetchedAt)}` : ''}
            </Text>
          </View>
        ) : null}
      </View>

      {bostonAsOf ? (
        <Text
          style={[styles.asOf, { color: colors.textSecondary }]}
          accessibilityLabel={bostonAsOf}
        >
          {bostonAsOf}
        </Text>
      ) : null}
    </View>
  );
}

function pickFreshestLabel(
  rows: ThreatQueryResult['sourceFreshness'],
  freshness: ThreatFreshness,
): string {
  if (freshness === 'mock') return 'Mock data';
  if (freshness === 'none' || rows.length === 0) return 'No source data';

  const withTime = rows
    .filter((r) => r.newestRecordAt)
    .sort((a, b) => Date.parse(b.newestRecordAt!) - Date.parse(a.newestRecordAt!));

  const top = withTime[0];
  if (!top?.newestRecordAt) {
    return freshness === 'stale' ? 'Official data · stale' : 'Sources · unknown age';
  }

  const ageMs = Date.now() - Date.parse(top.newestRecordAt);
  const days = ageMs / (24 * 60 * 60 * 1000);
  if (days >= 2) {
    return `${top.displayName} · ${Math.floor(days)} days old`;
  }
  return `${top.displayName} · ${formatTimeAgo(top.newestRecordAt)}`;
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  demo: {
    backgroundColor: '#B71C1C',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  demoText: {
    color: '#fff',
    fontWeight: '900',
    fontSize: 16,
    letterSpacing: 1.2,
  },
  row: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 8,
  },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: '100%',
  },
  pillText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  asOf: { fontSize: 12, fontWeight: '600' },
});
