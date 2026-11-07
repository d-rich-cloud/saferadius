import { Pressable, StyleSheet, Text, View } from 'react-native';

import { openDialer, openDirections } from '@/features/map/directions';
import { nearestOfType } from '@/features/services/selectNearest';
import { SERVICE_STYLES } from '@/theme/sourceStyles';
import { useThemeColors } from '@/theme/useThemeColors';
import type { EmergencyService, EmergencyServiceType } from '@/types/services';

type Props = {
  services: EmergencyService[];
  attribution: string;
  peekOnly?: boolean;
  onShare?: (service: EmergencyService) => void;
};

const SECTIONS: { type: EmergencyServiceType; title: string }[] = [
  { type: 'hospital', title: 'Hospitals' },
  { type: 'police', title: 'Police' },
  { type: 'fire', title: 'Fire' },
  { type: 'urgent_care', title: 'Urgent care (not ER)' },
];

export function ServicesListPanel({ services, attribution, peekOnly, onShare }: Props) {
  const colors = useThemeColors();

  if (peekOnly) {
    const counts = SECTIONS.map((s) => nearestOfType(services, s.type).length);
    return (
      <Text style={{ color: colors.text, fontWeight: '700' }}>
        {counts[0]} hospitals · {counts[1]} police · {counts[2]} fire · {counts[3]} urgent care
      </Text>
    );
  }

  return (
    <View style={{ gap: 14, paddingBottom: 24 }}>
      {SECTIONS.map((section) => {
        const rows = nearestOfType(services, section.type, 3);
        return (
          <View key={section.type} style={{ gap: 8 }}>
            <Text style={[styles.section, { color: colors.text }]}>{section.title}</Text>
            {rows.length === 0 ? (
              <Text style={{ color: colors.textSecondary }}>
                None found within ~10 miles. Showing what exists: 0 of 3.
              </Text>
            ) : (
              <>
                {rows.length < 3 ? (
                  <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                    Showing {rows.length} of 3 nearest within ~10 miles.
                  </Text>
                ) : null}
                {rows.map((svc) => (
                  <ServiceRow key={svc.id} service={svc} onShare={onShare} />
                ))}
              </>
            )}
          </View>
        );
      })}
      <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
        Distance is straight-line; drive time may differ.
      </Text>
      <Text style={{ color: colors.textSecondary, fontSize: 12 }}>{attribution}</Text>
    </View>
  );
}

function ServiceRow({
  service,
  onShare,
}: {
  service: EmergencyService;
  onShare?: (service: EmergencyService) => void;
}) {
  const colors = useThemeColors();
  const style = SERVICE_STYLES[service.type];
  const distance =
    service.distanceMeters < 1000
      ? `${Math.round(service.distanceMeters)} m`
      : `${(service.distanceMeters / 1000).toFixed(1)} km`;

  return (
    <View style={[styles.row, { borderColor: colors.border, backgroundColor: colors.background }]}>
      <View style={[styles.swatch, { backgroundColor: style.color }]} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={[styles.name, { color: colors.text }]}>{service.name}</Text>
        <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
          {distance}
          {service.address ? ` · ${service.address}` : ''}
        </Text>
        <View style={styles.badges}>
          {service.type === 'hospital' ? (
            service.hasEmergencyDept ? (
              <Text style={[styles.badge, { backgroundColor: '#2E7D32' }]}>
                Emergency department
              </Text>
            ) : (
              <Text style={[styles.badge, { backgroundColor: '#6D4C41' }]}>
                Emergency services not confirmed — call ahead
              </Text>
            )
          ) : null}
          {service.openNow != null ? (
            <Text
              style={[styles.badge, { backgroundColor: service.openNow ? '#1565C0' : '#546E7A' }]}
            >
              {service.openNow ? 'Open now' : 'Closed'}
            </Text>
          ) : null}
        </View>
        <View style={styles.actions}>
          {service.phone ? (
            <Pressable
              onPress={() => void openDialer(service.phone!)}
              accessibilityRole="button"
              accessibilityLabel={`Call ${service.name}`}
              style={[styles.btn, { backgroundColor: colors.tint }]}
            >
              <Text style={styles.btnText}>Call</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => void openDirections(service.latitude, service.longitude, service.name)}
            accessibilityRole="button"
            accessibilityLabel={`Directions to ${service.name}`}
            style={[styles.btn, { backgroundColor: colors.tint }]}
          >
            <Text style={styles.btnText}>Directions</Text>
          </Pressable>
          {onShare ? (
            <Pressable
              onPress={() => onShare(service)}
              accessibilityRole="button"
              accessibilityLabel={`Share ${service.name} to team`}
              style={[styles.btn, { backgroundColor: colors.tint }]}
            >
              <Text style={styles.btnText}>Share to team</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { fontSize: 16, fontWeight: '800' },
  row: {
    flexDirection: 'row',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  swatch: { width: 12, height: 12, borderRadius: 3, marginTop: 4 },
  name: { fontWeight: '800', fontSize: 15 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  badge: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    overflow: 'hidden',
  },
  actions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  btn: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { color: '#fff', fontWeight: '700' },
});
