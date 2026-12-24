import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MapHeaderStrip } from '@/features/map/MapHeaderStrip';
import { ServicesListPanel } from '@/features/map/ServicesListPanel';
import { TeamListPanel } from '@/features/map/TeamListPanel';
import { ThreatsListPanel } from '@/features/map/ThreatsListPanel';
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
import { useThemeColors } from '@/theme/useThemeColors';
import type { RadiusOptionId } from '@/utils/radius';
import { useMemo, useState } from 'react';

/**
 * Web fallback — no react-native-maps. Lists + header still work.
 */
export function MapHomeScreen() {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const radiusId = useRadiusStore((s) => s.radiusId);
  const radiusMeters = useRadiusStore((s) => s.radiusMeters);
  const setRadiusId = useRadiusStore((s) => s.setRadiusId);
  const filters = useMapFilterStore();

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

  const [tab, setTab] = useState<'threats' | 'services' | 'team'>('threats');

  const filtered = useMemo(
    () =>
      filterAndSortIncidents(threats.incidents, {
        sortMode: filters.sortMode,
        kinds: filters.kinds,
        categories: filters.categories,
        timeWindowHours: filters.timeWindowHours,
        minSeverity: filters.minSeverity,
      }),
    [threats.incidents, filters],
  );

  const emptyState = resolveEmptyState(threats, filtered.length);
  const teamReports = filtered
    .filter((i) => i.kind === 'team')
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top + 8 }]}>
      <MapHeaderStrip
        freshness={threats.freshness}
        sourceFreshness={threats.sourceFreshness}
        isOfflineCache={threats.isOfflineCache}
        fetchedAt={threats.fetchedAt}
        isDemo={threats.freshness === 'mock'}
        onOpenFreshness={() => undefined}
        radiusId={radiusId}
        onRadiusChange={(id: RadiusOptionId) => setRadiusId(id)}
      />

      <View
        style={[styles.banner, { backgroundColor: colors.surface, borderColor: colors.border }]}
      >
        <Text style={{ color: colors.text, fontWeight: '700' }}>Map unavailable on web</Text>
        <Text style={{ color: colors.textSecondary }}>
          Use iOS/Android for the full map. Lists below still work.
        </Text>
      </View>

      <View style={styles.tabs}>
        {(['threats', 'services', 'team'] as const).map((t) => (
          <Text
            key={t}
            onPress={() => setTab(t)}
            style={{
              color: tab === t ? colors.tint : colors.text,
              fontWeight: '800',
              marginRight: 16,
            }}
          >
            {t}
          </Text>
        ))}
      </View>

      <View style={{ flex: 1, paddingHorizontal: 12 }}>
        {tab === 'threats' ? (
          <ThreatsListPanel
            incidents={filtered}
            kindCounts={countByKind(filtered)}
            emptyState={emptyState}
            refreshing={threats.isFetching}
            onRefresh={() => threats.refetch()}
            onSelect={() => undefined}
            sourceFreshness={threats.sourceFreshness}
          />
        ) : null}
        {tab === 'services' ? (
          <ServicesListPanel services={places.services} attribution={places.attribution} />
        ) : null}
        {tab === 'team' ? <TeamListPanel teamReports={teamReports} /> : null}
      </View>

      <LocationPermissionGate
        permission={permission}
        errorMessage={errorMessage}
        onRequestPermission={requestPermission}
        onOpenSettings={openSystemSettings}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: 10, paddingHorizontal: 12 },
  banner: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 4 },
  tabs: { flexDirection: 'row', paddingHorizontal: 4 },
});
