import BottomSheet from '@gorhom/bottom-sheet';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type KeyboardEvent,
} from 'react-native';
import MapView, { Circle, PROVIDER_DEFAULT, PROVIDER_GOOGLE, type Region } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { sendMessage } from '@/features/chat/api';
import {
  buildIncidentCardPayload,
  buildServiceCardPayload,
  incidentCardBody,
  serviceCardBody,
} from '@/features/chat/cardPayloads';
import { clusterIncidents, type MapCluster } from '@/features/map/clusterIncidents';
import { CollapsibleLegend } from '@/features/map/CollapsibleLegend';
import { ClusterMarkerView } from '@/features/map/ClusterMarkerView';
import { EmergencyConfirmSheet } from '@/features/map/EmergencyConfirmSheet';
import { emergencyAndTeamLayout } from '@/features/map/emergencyLayout';
import { FreshnessSheet } from '@/features/map/FreshnessSheet';
import { IncidentDetailCard } from '@/features/map/IncidentDetailCard';
import { IncidentMarkerView } from '@/features/map/IncidentMarkerView';
import { MapBottomSheet } from '@/features/map/MapBottomSheet';
import { MapHeaderStrip } from '@/features/map/MapHeaderStrip';
import { ServiceMarkerView } from '@/features/map/ServiceMarkerView';
import { TeamMemberMarkerView } from '@/features/map/TeamMemberMarkerView';
import { TeamReportForm } from '@/features/map/TeamReportForm';
import {
  countByKind,
  filterAndSortIncidents,
  resolveEmptyState,
} from '@/features/map/filterIncidents';
import {
  ANDROID_MAPS_KEY_MISSING_COPY,
  ANDROID_MAPS_KEY_MISSING_DEV_LOG,
  canMountNativeMap,
} from '@/features/map/nativeMapAvailability';
import { bostonIncidentAsOfNote } from '@/features/threats/bostonAsOf';
import { buildStressIncidents } from '@/features/map/stressMarkers';
import { gatedLog, isProductionLike } from '@/lib/appEnv';
import { env } from '@/lib/env';
import { LocationPermissionGate } from '@/features/location/LocationPermissionGate';
import { useUserLocation } from '@/features/location/useUserLocation';
import { LocationShareExplainer } from '@/features/locationSharing/LocationShareExplainer';
import { fetchTeamLocations } from '@/features/locationSharing/api';
import { sharingUntilFromDuration } from '@/features/locationSharing/throttle';
import { useLiveLocationSharing } from '@/features/locationSharing/useLiveLocationSharing';
import { useEmergencyServices } from '@/features/services/useEmergencyServices';
import { useTeamsBootstrap } from '@/features/teams/useTeams';
import { useThreats } from '@/features/threats';
import { useLocationSharingStore } from '@/store/locationSharingStore';
import { useMapFilterStore } from '@/store/mapFilterStore';
import { useRadiusStore } from '@/store/radiusStore';
import { useSettingsStore } from '@/store/settingsStore';
import { useTeamStore } from '@/store/teamStore';
import { useThemeColors } from '@/theme/useThemeColors';
import type { EmergencyService } from '@/types/services';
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
  const stress300 = useSettingsStore((s) => s.stress300Markers);
  const activeTeamId = useTeamStore((s) => s.activeTeamId);
  const members = useTeamStore((s) => s.members);
  const assetUserId = useTeamStore((s) =>
    activeTeamId ? (s.teams.find((team) => team.id === activeTeamId)?.asset_user_id ?? null) : null,
  );
  useTeamsBootstrap();
  const { sharing, stopSharing } = useLiveLocationSharing();
  const setSharing = useLocationSharingStore((s) => s.setSharing);
  const [locationExplainer, setLocationExplainer] = useState(false);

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
  const { fontScale } = useWindowDimensions();
  const [sheetIndex, setSheetIndex] = useState(1);
  const [mapSize, setMapSize] = useState({ width: 0, height: 0 });
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  const teammateLocations = useQuery({
    queryKey: ['team-locations', activeTeamId],
    enabled: Boolean(activeTeamId),
    refetchInterval: 30_000,
    queryFn: () => fetchTeamLocations(activeTeamId!),
  });

  const filtered = useMemo(() => {
    const base = filterAndSortIncidents(threats.incidents, {
      sortMode,
      kinds,
      categories,
      timeWindowHours,
      minSeverity,
    });
    if (!stress300 || isProductionLike() || !location) return base;
    return [...base, ...buildStressIncidents(location, 300)];
  }, [
    threats.incidents,
    sortMode,
    kinds,
    categories,
    timeWindowHours,
    minSeverity,
    stress300,
    location,
  ]);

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

  const shareIncident = useCallback(
    async (incident: ThreatIncident) => {
      if (!activeTeamId) {
        Alert.alert('No active team', 'Join or create a team first.');
        return;
      }
      const freshnessNote =
        bostonIncidentAsOfNote(incident) ??
        (threats.freshness === 'stale'
          ? 'Source data may be days old — not live.'
          : threats.freshness === 'mock'
            ? 'Demo / mock data — not live.'
            : threats.isOfflineCache
              ? 'Showing cached data — may be outdated.'
              : undefined);
      const payload = buildIncidentCardPayload(incident, { freshnessNote });
      try {
        await sendMessage({
          teamId: activeTeamId,
          body: incidentCardBody(payload),
          kind: 'incident_card',
          payload,
          clientId: cryptoRandomUuid(),
        });
        Alert.alert('Shared', 'Incident card posted to team chat.');
      } catch (e) {
        Alert.alert('Share failed', e instanceof Error ? e.message : 'Unknown error');
      }
    },
    [activeTeamId, threats.freshness, threats.isOfflineCache],
  );

  const shareService = useCallback(
    async (service: EmergencyService) => {
      if (!activeTeamId) {
        Alert.alert('No active team', 'Join or create a team first.');
        return;
      }
      const payload = buildServiceCardPayload(service, places.attribution);
      try {
        await sendMessage({
          teamId: activeTeamId,
          body: serviceCardBody(payload),
          kind: 'service_card',
          payload,
          clientId: cryptoRandomUuid(),
        });
        Alert.alert('Shared', 'Service card posted to team chat.');
      } catch (e) {
        Alert.alert('Share failed', e instanceof Error ? e.message : 'Unknown error');
      }
    },
    [activeTeamId, places.attribution],
  );

  const openCardOnMap = useCallback((lat: number, lng: number) => {
    mapRef.current?.animateToRegion(
      {
        latitude: lat,
        longitude: lng,
        latitudeDelta: 0.02,
        longitudeDelta: 0.02,
      },
      300,
    );
  }, []);

  useEffect(() => {
    // Clear expired teammate rows client-side when sharing_until passed
    const rows = teammateLocations.data ?? [];
    const now = Date.now();
    for (const row of rows) {
      if (row.sharing_until && Date.parse(row.sharing_until) < now) {
        // Server cleanup via push-dispatch / RPC; UI hides stale-expired below
      }
    }
  }, [teammateLocations.data]);

  const isDemo = threats.freshness === 'mock';
  const mapsReady = canMountNativeMap(Platform.OS, env.googleMapsApiKey);

  useEffect(() => {
    if (!mapsReady) {
      gatedLog(ANDROID_MAPS_KEY_MISSING_DEV_LOG);
    }
  }, [mapsReady]);
  const mapProvider = Platform.OS === 'android' ? PROVIDER_GOOGLE : PROVIDER_DEFAULT;
  const sheetBottomPad = sheetIndex === 0 ? 100 : sheetIndex === 1 ? 280 : 40;
  const emergencyLayout =
    mapSize.height > 0
      ? emergencyAndTeamLayout({
          containerWidth: mapSize.width,
          containerHeight: mapSize.height,
          sheetIndex,
          topInset: insets.top,
          bottomInset: insets.bottom,
          keyboardHeight,
          fontScale,
          minTap: Platform.OS === 'android' ? 48 : 44,
        })
      : null;

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const onShow = (event: KeyboardEvent) => setKeyboardHeight(event.endCoordinates.height);
    const onHide = () => setKeyboardHeight(0);
    const showSub = Keyboard.addListener(showEvent, onShow);
    const hideSub = Keyboard.addListener(hideEvent, onHide);
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const visibleTeammates = useMemo(() => {
    const nowMs = Date.parse(new Date().toISOString());
    return (teammateLocations.data ?? []).filter(
      (row) => !row.sharing_until || Date.parse(row.sharing_until) > nowMs,
    );
  }, [teammateLocations.data]);

  return (
    <View
      style={[styles.root, { backgroundColor: colors.background }]}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setMapSize((prev) =>
          prev.width === width && prev.height === height ? prev : { width, height },
        );
      }}
    >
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
          {visibleTeammates.map((loc) => (
            <TeamMemberMarkerView
              key={`${loc.team_id}:${loc.user_id}`}
              location={loc}
              displayName={
                members.find((m) => m.user_id === loc.user_id)?.profiles?.display_name ?? undefined
              }
              isAsset={loc.user_id === assetUserId}
            />
          ))}
        </MapView>
      ) : (
        <View style={[styles.placeholder, { backgroundColor: colors.surface }]}>
          <Text style={[styles.placeholderTitle, { color: colors.text }]}>SafeRadius</Text>
          <Text style={{ color: colors.textSecondary, textAlign: 'center', lineHeight: 22 }}>
            {!mapsReady
              ? ANDROID_MAPS_KEY_MISSING_COPY
              : permission === 'checking'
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
        {sharing ? (
          <Pressable
            onPress={() => void stopSharing()}
            accessibilityRole="button"
            accessibilityLabel="Stop sharing live location"
            style={styles.sharingPill}
          >
            <Text style={styles.sharingPillText}>Sharing location · tap to stop</Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={() => setLocationExplainer(true)}
            accessibilityRole="button"
            accessibilityLabel="Share live location with team"
            style={[
              styles.shareLoc,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12 }}>
              Share location
            </Text>
          </Pressable>
        )}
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
              bostonIncidentAsOfNote(selected) ??
              (threats.freshness === 'stale'
                ? 'Source data may be days old — not live.'
                : threats.freshness === 'mock'
                  ? 'Demo / mock data — not live.'
                  : threats.isOfflineCache
                    ? 'Showing cached data — may be outdated.'
                    : undefined)
            }
            onClose={() => setSelected(null)}
            onShareToTeam={(incident) => void shareIncident(incident)}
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
            backgroundColor: '#B71C1C',
            left: emergencyLayout?.emergency.x ?? 0,
            top: emergencyLayout?.emergency.y ?? 0,
            width: emergencyLayout?.emergency.width,
            height: emergencyLayout?.emergency.height,
            borderRadius: (emergencyLayout?.emergency.width ?? 64) / 2,
            opacity: emergencyLayout ? 1 : 0,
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
        onOpenCardOnMap={openCardOnMap}
        onShareService={(svc) => void shareService(svc)}
        sourceFreshness={threats.sourceFreshness}
        tabRowPaddingRight={emergencyLayout?.tabRowPaddingRight}
        tabMinHeight={emergencyLayout?.team.height}
        keyboardHeight={keyboardHeight}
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

      <LocationShareExplainer
        visible={locationExplainer}
        onCancel={() => setLocationExplainer(false)}
        onConfirm={(duration) => {
          if (!activeTeamId) {
            Alert.alert('No active team', 'Join or create a team first.');
            setLocationExplainer(false);
            return;
          }
          setSharing({
            sharing: true,
            teamId: activeTeamId,
            duration,
            sharingUntil: sharingUntilFromDuration(duration),
          });
          setLocationExplainer(false);
        }}
      />
    </View>
  );
}

function cryptoRandomUuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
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
  sharingPill: {
    backgroundColor: '#00695C',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  sharingPillText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  shareLoc: {
    alignSelf: 'flex-start',
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
