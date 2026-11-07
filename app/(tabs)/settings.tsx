import { StyleSheet, Text, View } from 'react-native';

import { useRadiusStore } from '@/store/radiusStore';
import { useThemeColors } from '@/theme/useThemeColors';
import { RADIUS_OPTIONS } from '@/utils/radius';

export default function SettingsScreen() {
  const colors = useThemeColors();
  const radiusId = useRadiusStore((state) => state.radiusId);
  const radiusMeters = useRadiusStore((state) => state.radiusMeters);
  const selected = RADIUS_OPTIONS.find((option) => option.id === radiusId);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.title, { color: colors.text }]}>Settings</Text>
      <Text style={[styles.body, { color: colors.textSecondary }]}>
        Milestone 1–2 foundation. Auth, teams, and data providers arrive in later milestones.
      </Text>

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Saved search radius</Text>
        <Text style={[styles.cardBody, { color: colors.textSecondary }]}>
          {selected?.label ?? radiusId} ({radiusMeters} m)
        </Text>
        <Text style={[styles.note, { color: colors.textSecondary }]}>
          Selection persists on this device via AsyncStorage.
        </Text>
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Privacy (v1)</Text>
        <Text style={[styles.cardBody, { color: colors.textSecondary }]}>
          Location is requested for foreground use only. Background tracking is not enabled.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    gap: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
  },
  body: {
    fontSize: 16,
    lineHeight: 24,
  },
  card: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    gap: 6,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  cardBody: {
    fontSize: 15,
    lineHeight: 22,
  },
  note: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 4,
  },
});
