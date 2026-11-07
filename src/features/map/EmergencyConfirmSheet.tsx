import * as Clipboard from 'expo-clipboard';
import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { NOT_FOR_EMERGENCIES_LINE } from '@/constants/disclaimer';
import { openDialer } from '@/features/map/directions';
import { nearestHospitalWithEr, nearestPolice } from '@/features/services/selectNearest';
import type { EmergencyService } from '@/types/services';
import { useThemeColors } from '@/theme/useThemeColors';

type Props = {
  visible: boolean;
  latitude: number | null;
  longitude: number | null;
  services: EmergencyService[];
  onClose: () => void;
};

/**
 * Confirmation sheet for 911. Never auto-dials — user must tap "Call 911".
 */
export function EmergencyConfirmSheet({ visible, latitude, longitude, services, onClose }: Props) {
  const colors = useThemeColors();
  const [address, setAddress] = useState<string | null>(null);
  const hospital = nearestHospitalWithEr(services);
  const police = nearestPolice(services);

  useEffect(() => {
    if (!visible || latitude == null || longitude == null) return;
    let cancelled = false;
    void (async () => {
      try {
        const results = await Location.reverseGeocodeAsync({ latitude, longitude });
        if (cancelled) return;
        const first = results[0];
        if (!first) {
          setAddress(null);
          return;
        }
        const line = [first.name, first.street, first.city, first.region, first.postalCode]
          .filter(Boolean)
          .join(', ');
        setAddress(line || null);
      } catch {
        if (!cancelled) setAddress(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [visible, latitude, longitude]);

  const coordsText =
    latitude != null && longitude != null
      ? `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`
      : 'Location unavailable';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: colors.overlay }]}>
        <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
          <Text style={[styles.title, { color: colors.danger }]}>Emergency</Text>
          <Text style={{ color: colors.danger, fontWeight: '800' }}>
            {NOT_FOR_EMERGENCIES_LINE}
          </Text>
          <Text style={{ color: colors.textSecondary }}>
            Confirm before calling. This opens the dialer with 911 — it does not dial automatically.
          </Text>

          <Text style={[styles.label, { color: colors.text }]}>Your location</Text>
          <Pressable
            onPress={() => void Clipboard.setStringAsync(address ?? coordsText)}
            accessibilityRole="button"
            accessibilityLabel="Copy address"
            style={[
              styles.copyBox,
              { borderColor: colors.border, backgroundColor: colors.background },
            ]}
          >
            <Text style={[styles.address, { color: colors.text }]}>
              {address ?? 'Address unavailable — use coordinates'}
            </Text>
            <Text style={[styles.coords, { color: colors.text }]}>{coordsText}</Text>
            <Text style={{ color: colors.tint, fontWeight: '700', marginTop: 6 }}>Tap to copy</Text>
          </Pressable>

          {hospital ? (
            <View style={styles.nearby}>
              <Text style={[styles.label, { color: colors.text }]}>
                Nearest hospital (ER confirmed)
              </Text>
              <Text style={{ color: colors.text }}>{hospital.name}</Text>
              {hospital.phone ? (
                <Pressable
                  onPress={() => void openDialer(hospital.phone!)}
                  accessibilityRole="button"
                >
                  <Text style={{ color: colors.tint, fontWeight: '700' }}>{hospital.phone}</Text>
                </Pressable>
              ) : (
                <Text style={{ color: colors.textSecondary }}>No phone on file</Text>
              )}
            </View>
          ) : null}

          {police ? (
            <View style={styles.nearby}>
              <Text style={[styles.label, { color: colors.text }]}>Nearest police</Text>
              <Text style={{ color: colors.text }}>{police.name}</Text>
              {police.phone ? (
                <Pressable
                  onPress={() => void openDialer(police.phone!)}
                  accessibilityRole="button"
                >
                  <Text style={{ color: colors.tint, fontWeight: '700' }}>{police.phone}</Text>
                </Pressable>
              ) : (
                <Text style={{ color: colors.textSecondary }}>No phone on file</Text>
              )}
            </View>
          ) : null}

          <Pressable
            onPress={() => void Linking.openURL('tel:911')}
            accessibilityRole="button"
            accessibilityLabel="Call 911. Opens phone dialer."
            style={[styles.call911, { backgroundColor: colors.danger }]}
          >
            <Text style={styles.call911Text}>Call 911</Text>
          </Pressable>

          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            style={[styles.cancel, { borderColor: colors.border }]}
          >
            <Text style={{ color: colors.text, fontWeight: '700' }}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    padding: 18,
    gap: 12,
  },
  title: { fontSize: 22, fontWeight: '900' },
  label: { fontWeight: '800', marginTop: 4 },
  copyBox: { borderWidth: 1, borderRadius: 12, padding: 14 },
  address: { fontSize: 18, fontWeight: '700', lineHeight: 24 },
  coords: { fontSize: 20, fontWeight: '800', marginTop: 6, fontVariant: ['tabular-nums'] },
  nearby: { gap: 4 },
  call911: {
    minHeight: 56,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  call911Text: { color: '#fff', fontSize: 18, fontWeight: '900' },
  cancel: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
