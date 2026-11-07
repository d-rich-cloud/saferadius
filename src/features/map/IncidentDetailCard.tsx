import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { openDirections } from '@/features/map/directions';
import { labelForKind, SOURCE_STYLES, colorForIncident } from '@/theme/sourceStyles';
import { useThemeColors } from '@/theme/useThemeColors';
import type { ThreatIncident } from '@/types/threat';
import { formatTimeAgo } from '@/utils/time';

type Props = {
  incident: ThreatIncident;
  freshnessNote?: string;
  onClose: () => void;
  onShareToTeam?: (incident: ThreatIncident) => void;
};

export function IncidentDetailCard({ incident, freshnessNote, onClose, onShareToTeam }: Props) {
  const colors = useThemeColors();
  const style = SOURCE_STYLES[incident.kind];
  const swatch = colorForIncident(incident.kind, incident.severity);
  const distance =
    incident.distanceMeters != null
      ? incident.distanceMeters < 1000
        ? `${Math.round(incident.distanceMeters)} m`
        : `${(incident.distanceMeters / 1000).toFixed(1)} km`
      : '—';

  return (
    <View
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
      accessibilityViewIsModal
    >
      <View style={styles.header}>
        <View style={[styles.swatch, { backgroundColor: swatch }]} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.type, { color: colors.text }]}>{incident.type}</Text>
          <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
            {labelForKind(incident.kind)}
          </Text>
        </View>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close incident details"
          style={styles.close}
        >
          <Text style={{ color: colors.text, fontWeight: '700' }}>✕</Text>
        </Pressable>
      </View>

      <Text style={[styles.desc, { color: colors.text }]} numberOfLines={4}>
        {incident.description}
      </Text>
      <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
        {style.shortLabel} · {formatTimeAgo(incident.occurredAt)} · {distance}
      </Text>
      {freshnessNote ? (
        <Text style={{ color: colors.warning, fontSize: 12, marginTop: 4 }}>{freshnessNote}</Text>
      ) : null}

      <View style={styles.actions}>
        <ActionButton
          label="Share to team"
          onPress={() => {
            console.log('[SafeRadius] Share to team stub', incident.id);
            onShareToTeam?.(incident);
          }}
          tint={colors.tint}
        />
        <ActionButton
          label="Directions"
          onPress={() => void openDirections(incident.latitude, incident.longitude, incident.type)}
          tint={colors.tint}
        />
        {incident.sourceUrl ? (
          <ActionButton
            label="Open source"
            onPress={() => void Linking.openURL(incident.sourceUrl!)}
            tint={colors.tint}
          />
        ) : null}
      </View>
    </View>
  );
}

function ActionButton({
  label,
  onPress,
  tint,
}: {
  label: string;
  onPress: () => void;
  tint: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.action, { backgroundColor: tint }]}
    >
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 8,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  swatch: { width: 14, height: 14, borderRadius: 4 },
  type: { fontSize: 17, fontWeight: '800' },
  desc: { fontSize: 15, lineHeight: 21 },
  close: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  action: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: { color: '#fff', fontWeight: '700', fontSize: 14 },
});
