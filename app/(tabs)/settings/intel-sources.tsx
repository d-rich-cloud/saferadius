import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';

import { fetchPlacesStatus } from '@/features/services/placesClient';
import { fetchProxyStatus } from '@/features/threats/intel/proxyClient';
import { SOURCE_CATALOG } from '@/features/threats/sourceCatalog';
import { formatTimeAgo } from '@/utils/time';
import { useIntelSourcesStore, type IntelSourceId } from '@/store/intelSourcesStore';
import { useThemeColors } from '@/theme/useThemeColors';
import { SourceLegend } from '@/theme/SourceLegend';
import { labelForKind } from '@/theme/sourceStyles';
import type { PlacesProviderStatus } from '@/types/services';

export default function IntelSourcesScreen() {
  const colors = useThemeColors();
  const enabled = useIntelSourcesStore((s) => s.enabled);
  const configured = useIntelSourcesStore((s) => s.configured);
  const lastSuccessAt = useIntelSourcesStore((s) => s.lastSuccessAt);
  const setEnabled = useIntelSourcesStore((s) => s.setEnabled);
  const setConfigured = useIntelSourcesStore((s) => s.setConfigured);
  const [loading, setLoading] = useState(true);
  const [placesStatus, setPlacesStatus] = useState<PlacesProviderStatus>('not_configured');

  useEffect(() => {
    let alive = true;
    void (async () => {
      const [status, places] = await Promise.all([fetchProxyStatus(), fetchPlacesStatus()]);
      if (!alive) return;
      if (status?.providers) {
        setConfigured({
          dataminr: status.providers.dataminr,
          citizen: status.providers.citizen,
          crimeometer: status.providers.crimeometer,
          spotcrime: status.providers.spotcrime,
          // Open data / team / mock do not need proxy secrets
          'socrata-chicago': true,
          'socrata-nyc': true,
          'socrata-la': true,
          'boston-open-data': true,
          team: true,
          mock: true,
        });
      } else {
        setConfigured({
          dataminr: false,
          citizen: false,
          crimeometer: false,
          spotcrime: false,
          'socrata-chicago': true,
          'socrata-nyc': true,
          'socrata-la': true,
          'boston-open-data': true,
          team: true,
          mock: true,
        });
      }
      if (places) {
        setPlacesStatus(places.places);
      } else {
        setPlacesStatus('osm');
      }
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [setConfigured]);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}
    >
      <Text style={[styles.title, { color: colors.text }]}>Intel Sources</Text>
      <Text style={{ color: colors.textSecondary, lineHeight: 22 }}>
        Toggle sources for your team. Paid feeds run through the Supabase intel-proxy — credentials
        never ship in the app.
      </Text>

      {loading ? <ActivityIndicator color={colors.tint} /> : null}

      {SOURCE_CATALOG.map((entry) => {
        const isConfigured = configured[entry.id] !== false || !entry.requiresCredentials;
        const isOn = enabled[entry.id] !== false;
        const statusLabel = statusText(entry.id, isConfigured, isOn, lastSuccessAt[entry.id]);

        return (
          <View
            key={entry.id}
            style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <View style={styles.row}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[styles.name, { color: colors.text }]}>{entry.displayName}</Text>
                <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                  {labelForKind(entry.kind)}
                </Text>
              </View>
              <Switch
                value={isOn && isConfigured}
                disabled={!isConfigured}
                onValueChange={(value) => setEnabled(entry.id, value)}
                accessibilityLabel={`Toggle ${entry.displayName}`}
              />
            </View>
            <Text style={{ color: colors.textSecondary, lineHeight: 20 }}>{entry.description}</Text>
            <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
              Typical freshness: {entry.typicalFreshness}
            </Text>
            <Text
              style={{
                color: !isConfigured ? colors.warning : colors.textSecondary,
                fontWeight: '600',
                fontSize: 13,
              }}
            >
              {statusLabel}
            </Text>
            {!isConfigured && entry.requiresCredentials ? (
              <Text style={{ color: colors.warning, fontSize: 13 }}>
                Not connected — ask your admin
              </Text>
            ) : null}
          </View>
        );
      })}

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.name, { color: colors.text }]}>Places (emergency services)</Text>
        <Text style={{ color: colors.textSecondary, lineHeight: 20 }}>
          Nearest hospitals, police, and fire stations. Primary: Google Places API (New) via
          intel-proxy `/places`. Fallback: OpenStreetMap Overpass via `/places-osm`.
        </Text>
        <Text style={{ color: colors.textSecondary, fontWeight: '600', fontSize: 13 }}>
          Status:{' '}
          {placesStatus === 'google'
            ? 'Google Places configured'
            : placesStatus === 'osm'
              ? 'Using OpenStreetMap Overpass (Google key not set or failed)'
              : placesStatus === 'error'
                ? 'Error contacting proxy'
                : 'Not configured'}
        </Text>
        <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
          Attribution shown in the Services tab per provider terms (Google / © OpenStreetMap
          contributors).
        </Text>
      </View>

      <SourceLegend />

      <Pressable
        onPress={() => {
          setLoading(true);
          void Promise.all([fetchProxyStatus(), fetchPlacesStatus()]).then(([status, places]) => {
            if (status?.providers) {
              setConfigured({
                dataminr: status.providers.dataminr,
                citizen: status.providers.citizen,
                crimeometer: status.providers.crimeometer,
                spotcrime: status.providers.spotcrime,
              });
            }
            if (places) setPlacesStatus(places.places);
            setLoading(false);
          });
        }}
        style={[styles.refresh, { borderColor: colors.border }]}
      >
        <Text style={{ color: colors.text, fontWeight: '600' }}>Refresh connection status</Text>
      </Pressable>
    </ScrollView>
  );
}

function statusText(
  id: IntelSourceId,
  configured: boolean,
  enabled: boolean,
  lastSuccessAt?: string,
): string {
  if (!configured) return 'Status: Not configured';
  if (!enabled) return 'Status: Disabled';
  if (lastSuccessAt) return `Status: Connected · last ok ${formatTimeAgo(lastSuccessAt)}`;
  return 'Status: Connected';
}

const styles = StyleSheet.create({
  title: { fontSize: 24, fontWeight: '800' },
  card: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { fontSize: 17, fontWeight: '700' },
  refresh: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
