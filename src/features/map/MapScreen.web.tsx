import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LocationPermissionGate } from '@/features/location/LocationPermissionGate';
import { useUserLocation } from '@/features/location/useUserLocation';
import { RadiusSelector } from '@/features/map/RadiusSelector';
import { useRadiusStore } from '@/store/radiusStore';
import { useThemeColors } from '@/theme/useThemeColors';
import type { ThreatQueryKey } from '@/types/map';

type Props = {
  onThreatQueryKeyChange?: (key: ThreatQueryKey | null) => void;
};

/**
 * Web fallback: react-native-maps is not supported on web in this project.
 * Native MapScreen handles iOS/Android.
 */
export function MapScreen({ onThreatQueryKeyChange }: Props) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const radiusId = useRadiusStore((state) => state.radiusId);
  const radiusMeters = useRadiusStore((state) => state.radiusMeters);
  const setRadiusId = useRadiusStore((state) => state.setRadiusId);

  const { permission, location, errorMessage, requestPermission, openSystemSettings } =
    useUserLocation();

  useEffect(() => {
    if (!location) {
      onThreatQueryKeyChange?.(null);
      return;
    }
    onThreatQueryKeyChange?.({
      lat: location.latitude,
      lng: location.longitude,
      radiusMeters,
    });
  }, [location, radiusMeters, onThreatQueryKeyChange]);

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View style={[styles.placeholder, { backgroundColor: colors.surface }]}>
        <Text style={[styles.title, { color: colors.text }]}>SafeRadius</Text>
        <Text style={[styles.body, { color: colors.textSecondary }]}>
          Map preview is available on iOS and Android. Web shows location and radius controls only.
        </Text>
        {location ? (
          <Text style={[styles.meta, { color: colors.text }]}>
            {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)} · {radiusMeters} m
          </Text>
        ) : null}
      </View>

      <View
        style={[
          styles.controls,
          {
            top: insets.top + 12,
            backgroundColor: colors.surface,
            borderColor: colors.border,
          },
        ]}
      >
        <Text style={[styles.brand, { color: colors.tint }]}>SafeRadius</Text>
        <RadiusSelector value={radiusId} onChange={setRadiusId} />
      </View>

      <LocationPermissionGate
        permission={permission}
        errorMessage={errorMessage}
        onRequestPermission={() => {
          void requestPermission();
        }}
        onOpenSettings={() => {
          void openSystemSettings();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  placeholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    gap: 10,
  },
  title: { fontSize: 28, fontWeight: '800' },
  body: { fontSize: 16, lineHeight: 24, textAlign: 'center' },
  meta: { fontSize: 14, fontWeight: '600', marginTop: 8 },
  controls: {
    position: 'absolute',
    left: 16,
    right: 16,
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
    gap: 8,
    zIndex: 10,
  },
  brand: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
});
