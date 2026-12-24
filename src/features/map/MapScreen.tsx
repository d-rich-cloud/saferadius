import { useEffect, useMemo, useRef } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import MapView, { Circle, PROVIDER_DEFAULT, PROVIDER_GOOGLE, type Region } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LocationPermissionGate } from '@/features/location/LocationPermissionGate';
import {
  ANDROID_MAPS_KEY_MISSING_COPY,
  ANDROID_MAPS_KEY_MISSING_DEV_LOG,
  canMountNativeMap,
} from '@/features/map/nativeMapAvailability';
import { gatedLog } from '@/lib/appEnv';
import { env } from '@/lib/env';
import { useUserLocation } from '@/features/location/useUserLocation';
import { RadiusSelector } from '@/features/map/RadiusSelector';
import { useRadiusStore } from '@/store/radiusStore';
import { useThemeColors } from '@/theme/useThemeColors';
import type { ThreatQueryKey } from '@/types/map';

type Props = {
  onThreatQueryKeyChange?: (key: ThreatQueryKey | null) => void;
};

export function MapScreen({ onThreatQueryKeyChange }: Props) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const mapRef = useRef<MapView | null>(null);

  const radiusId = useRadiusStore((state) => state.radiusId);
  const radiusMeters = useRadiusStore((state) => state.radiusMeters);
  const setRadiusId = useRadiusStore((state) => state.setRadiusId);

  const { permission, location, errorMessage, requestPermission, openSystemSettings } =
    useUserLocation();

  const region = useMemo<Region | null>(() => {
    if (!location) return null;
    return {
      latitude: location.latitude,
      longitude: location.longitude,
      latitudeDelta: metersToLatitudeDelta(radiusMeters),
      longitudeDelta: metersToLongitudeDelta(radiusMeters, location.latitude),
    };
  }, [location, radiusMeters]);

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

  useEffect(() => {
    if (!region || !mapRef.current) return;
    mapRef.current.animateToRegion(region, 350);
  }, [region]);

  const mapProvider = Platform.OS === 'android' ? PROVIDER_GOOGLE : PROVIDER_DEFAULT;
  const mapsReady = canMountNativeMap(Platform.OS, env.googleMapsApiKey);

  useEffect(() => {
    if (!mapsReady) {
      gatedLog(ANDROID_MAPS_KEY_MISSING_DEV_LOG);
    }
  }, [mapsReady]);

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {mapsReady && region && location ? (
        <MapView
          ref={mapRef}
          style={StyleSheet.absoluteFill}
          provider={mapProvider}
          initialRegion={region}
          showsUserLocation
          showsMyLocationButton={false}
          showsCompass
          loadingEnabled
          accessibilityLabel="Map showing your location and selected search radius"
        >
          <Circle
            center={{
              latitude: location.latitude,
              longitude: location.longitude,
            }}
            radius={radiusMeters}
            strokeWidth={2}
            strokeColor={colors.radiusStroke}
            fillColor={colors.radiusFill}
          />
        </MapView>
      ) : (
        <View style={[styles.placeholder, { backgroundColor: colors.surface }]}>
          <Text style={[styles.placeholderTitle, { color: colors.text }]}>SafeRadius</Text>
          <Text style={[styles.placeholderBody, { color: colors.textSecondary }]}>
            {!mapsReady
              ? ANDROID_MAPS_KEY_MISSING_COPY
              : permission === 'checking'
                ? 'Checking location permission…'
                : 'Waiting for location to show the map.'}
          </Text>
        </View>
      )}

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
        <Text style={[styles.hint, { color: colors.textSecondary }]}>
          Search radius · {Math.round(radiusMeters)} m
        </Text>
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

function metersToLatitudeDelta(meters: number): number {
  // ~111_320 meters per degree of latitude; pad so the circle fits comfortably.
  return (meters * 2.6) / 111_320;
}

function metersToLongitudeDelta(meters: number, latitude: number): number {
  const metersPerDegree = 111_320 * Math.max(Math.cos((latitude * Math.PI) / 180), 0.2);
  return (meters * 2.6) / metersPerDegree;
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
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
  hint: {
    fontSize: 13,
  },
  placeholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    gap: 8,
  },
  placeholderTitle: {
    fontSize: 28,
    fontWeight: '800',
  },
  placeholderBody: {
    fontSize: 16,
    textAlign: 'center',
    lineHeight: 22,
  },
});
