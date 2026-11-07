import BottomSheet from '@gorhom/bottom-sheet';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Circle, PROVIDER_DEFAULT, PROVIDER_GOOGLE, type Region } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { clusterIncidents, type MapCluster } from '@/features/map/clusterIncidents';
import { CollapsibleLegend } from '@/features/map/CollapsibleLegend';
import { ClusterMarkerView } from '@/features/map/ClusterMarkerView';
import { EmergencyConfirmSheet } from '@/features/map/EmergencyConfirmSheet';
import { FreshnessSheet } from '@/features/map/FreshnessSheet';
import { IncidentDetailCard } from '@/features/map/IncidentDetailCard';
import { IncidentMarkerView } from '@/features/map/IncidentMarkerView';
import { MapBottomSheet } from '@/features/map/MapBottomSheet';
import { MapHeaderStrip } from '@/features/map/MapHeaderStrip';
import { ServiceMarkerView } from '@/features/map/ServiceMarkerView';
import { TeamReportForm } from '@/features/map/TeamReportForm';
import {
  countByKind,
  filterAndSortIncidents,
  resolveEmptyState,
} from '@/features/map/filterIncidents';
import { LocationPermissionGate } from '@/features/location/LocationPermissionGate';
import { useUserLocation } from '@/features/location/useUserLocation';
import { useEmergencyServices } from '@/features/services/useEmergencyServices';
import { useThreats } from '@/features/threats';
import { useMapFilterStore } from '@/store/mapFilterStore';
import { useRadiusStore } from '@/store/radiusStore';
import { useSettingsStore } from '@/store/settingsStore';
import { useThemeColors } from '@/theme/useThemeColors';
import type { ThreatIncident } from '@/types/threat';
import type { RadiusOptionId } from '@/utils/radius';

export function MapHomeScreen() {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const mapRef = useRef<MapView | null>(null);
  const sheetRef = useRef<BottomSheet>(null);

  const radiusId = useRadiusStore((s) => s.radiusId);
  const radiusMeters = useRadiusStore((s) => s.radiusMeters);
  const setRadiusId = useRadiusStore((s) => s.setRadiusId);
  const showServiceMarkers = useSettingsStore((s) => s.showServiceMarkers);

  const sortMode = useMapFilterStore((s) => s.sortMode);
  const kinds = useMapFilterStore((s) => s.kinds);
  const categories = useMapFilterStore((s) => s.categories);
  const timeWindowHours = useMapFilterStore((s) => s.timeWindowHours);
  const minSeverity = useMapFilterStore((s) => s.minSeverity);

  const { permission, location, errorMessage, requestPermission, openSystemSettings } =
    useUserLocation();

  const threats = useThreats({
    lat: location?.latitude,
    lng: location?.longitude,
    radiusMeters,
  });

  const places = useEmergencyServices({
    lat: location?.latitude,
    lng: location?.longitude,
  });

  const [selected, setSelected] = useState<ThreatIncident | null>(null);
  const [freshnessOpen, setFreshnessOpen] = useState(false);
  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const [reportCoords, setReportCoords] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [sheetIndex, setSheetIndex] = useState(1);

  const filtered = useMemo(
    () =>
      filterAndSortIncidents(threats.incidents, {
        sortMode,
        kinds,
        categories,
        timeWindowHours,
        minSeverity,
      }),
    [threats.incidents, sortMode, kinds, categories, timeWindowHours, minSeverity],
  );

  const filteredCounts = useMemo(() => countByKind(filtered), [filtered]);
  const emptyState = useMemo(
    () => resolveEmptyState(threats, filtered.length),
    [threats, filtered.length],
  );

  const { clusters, singles } = useMemo(() => clusterIncidents(filtered), [filtered]);
  const teamReports = useMemo(
    () =>
      filtered
        .filter((i) => i.kind === 'team')
        .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt)),
    [filtered],
  );

  const region = useMemo<Region | null>(() => {
    if (!location) return null;
    return {
      latitude: location.latitude,
      longitude: location.longitude,
      latitudeDelta: metersToLatitudeDelta(radiusMeters),
      longitudeDelta: metersToLongitudeDelta(radiusMeters, location.latitude),
    };
  }, [location, radiusMeters]);

  const recenter = useCallback(() => {
    if (!region || !mapRef.current) return;
    mapRef.current.animateToRegion(region, 350);
  }, [region]);

  const onSelectThreat = useCallback((incident: ThreatIncident) => {
    setSelected(incident);
    mapRef.current?.animateToRegion(
      {
        latitude: incident.latitude,
        longitude: incident.longitude,
        latitudeDelta: 0.02,
        longitudeDelta: 0.02,
      },
      300,
    );
  }, []);

  const onClusterPress = useCallback((cluster: MapCluster) => {
    mapRef.current?.animateToRegion(
      {
        latitude: cluster.latitude,
        longitude: cluster.longitude,
        latitudeDelta: 0.01,
        longitudeDelta: 0.01,
      },
      300,
    );
  }, []);

  const isDemo = threats.freshness === 'mock';
  const mapProvider = Platform.OS === 'android' ? PROVIDER_GOOGLE : PROVIDER_DEFAULT;
  const sheetBottomPad = sheetIndex === 0 ? 100 : sheetIndex === 1 ? 280 : 40;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {region && location ? (
        <MapView
          ref={mapRef}
          style={StyleSheet.absoluteFill}
          provider={mapProvider}
          initialRegion={region}
          showsUserLocation
          showsMyLocationButton={false}
          showsCompass
          loadingEnabled
          onLongPress={(e) => {
            const { latitude, longitude } = e.nativeEvent.coordinate;
            setReportCoords({ latitude, longitude });
          }}
          accessibilityLabel="Map showing your location, search radius, and incidents"
        >
          <Circle
            center={{ latitude: location.latitude, longitude: location.longitude }}
            radius={radiusMeters}
            strokeWidth={2}
            strokeColor={colors.radiusStroke}
            fillColor={colors.radiusFill}
          />
          {singles.map((incident) => (
            <IncidentMarkerView key={incident.id} incident={incident} onPress={onSelectThreat} />
          ))}
          {clusters.map((cluster) => (
            <ClusterMarkerView key={cluster.id} cluster={cluster} onPress={onClusterPress} />
          ))}
          {showServiceMarkers
            ? places.services.map((svc) => <ServiceMarkerView key={svc.id} service={svc} />)
            : null}
        </MapView>
      ) : (
        <View style={[styles.placeholder, { backgroundColor: colors.surface }]}>
          <Text style={[styles.placeholderTitle, { color: colors.text }]}>SafeRadius</Text>
          <Text style={{ color: colors.textSecondary }}>
            {permission === 'checking'
              ? 'Checking location permission…'
              : 'Waiting for location to show the map.'}
          </Text>
        </View>
      )}

      <View style={[styles.top, { top: insets.top + 8 }]} pointerEvents="box-none">
        <MapHeaderStrip
          freshness={threats.freshness}
          sourceFreshness={threats.sourceFreshness}
          isOfflineCache={threats.isOfflineCache}
          fetchedAt={threats.fetchedAt}
          isDemo={isDemo}
          onOpenFreshness={() => setFreshnessOpen(true)}
          radiusId={radiusId}
          onRadiusChange={(id: RadiusOptionId) => setRadiusId(id)}
        />
        <View style={styles.legendRow} pointerEvents="box-none">
          <CollapsibleLegend showServices={showServiceMarkers} />
          <Pressable
            onPress={recenter}
            accessibilityRole="button"
            accessibilityLabel="Recenter map on me"
            style={[
              styles.recenter,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={{ color: colors.text, fontWeight: '800' }}>◎</Text>
          </Pressable>
        </View>
      </View>

      {selected ? (
        <View style={[styles.detail, { bottom: sheetBottomPad + insets.bottom }]}>
          <IncidentDetailCard
            incident={selected}
            freshnessNote={
              threats.freshness === 'stale'
                ? 'Source data may be days old — not live.'
                : threats.freshness === 'mock'
                  ? 'Demo / mock data — not live.'
                  : threats.isOfflineCache
                    ? 'Showing cached data — may be outdated.'
                    : undefined
            }
            onClose={() => setSelected(null)}
          />
        </View>
      ) : null}

      <Pressable
        onPress={() => setEmergencyOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="Emergency. Opens 911 confirmation."
        style={[
          styles.emergency,
          {
            bottom: (sheetIndex === 0 ? 100 : 300) + insets.bottom,
            backgroundColor: '#B71C1C',
          },
        ]}
      >
        <Text style={styles.emergencyText}>911</Text>
      </Pressable>

      <MapBottomSheet
        ref={sheetRef}
        kindCounts={filteredCounts}
        filteredIncidents={filtered}
        teamReports={teamReports}
        emptyState={emptyState}
        refreshing={threats.isFetching}
        onRefresh={() => {
          threats.refetch();
          places.refetch();
        }}
        onSelectThreat={onSelectThreat}
        services={places.services}
        attribution={places.attribution}
        onTeamResolved={() => threats.refetch()}
        onIndexChange={setSheetIndex}
      />

      <LocationPermissionGate
        permission={permission}
        errorMessage={errorMessage}
        onRequestPermission={requestPermission}
        onOpenSettings={openSystemSettings}
      />

      <FreshnessSheet
        visible={freshnessOpen}
        rows={threats.sourceFreshness}
        onClose={() => setFreshnessOpen(false)}
      />

      <EmergencyConfirmSheet
        visible={emergencyOpen}
        latitude={location?.latitude ?? null}
        longitude={location?.longitude ?? null}
        services={places.services}
        onClose={() => setEmergencyOpen(false)}
      />

      {reportCoords ? (
        <TeamReportForm
          visible
          latitude={reportCoords.latitude}
          longitude={reportCoords.longitude}
          onClose={() => setReportCoords(null)}
          onCreated={() => threats.refetch()}
        />
      ) : null}
    </View>
  );
}

function metersToLatitudeDelta(meters: number): number {
  return (meters / 111_320) * 2.4;
}

function metersToLongitudeDelta(meters: number, latitude: number): number {
  const cos = Math.max(Math.cos((latitude * Math.PI) / 180), 0.01);
  return (meters / (111_320 * cos)) * 2.4;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  top: {
    position: 'absolute',
    left: 12,
    right: 12,
    gap: 8,
    zIndex: 10,
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  recenter: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detail: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 20,
  },
  emergency: {
    position: 'absolute',
    right: 16,
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 25,
    borderWidth: 3,
    borderColor: '#fff',
  },
  emergencyText: { color: '#fff', fontWeight: '900', fontSize: 18 },
  placeholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 8,
  },
  placeholderTitle: { fontSize: 28, fontWeight: '800' },
});
