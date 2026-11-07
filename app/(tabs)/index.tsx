import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { MapScreen } from '@/features/map';
import { useThemeColors } from '@/theme/useThemeColors';
import type { ThreatQueryKey } from '@/types/map';

export default function MapTabScreen() {
  const colors = useThemeColors();
  const [queryKey, setQueryKey] = useState<ThreatQueryKey | null>(null);

  const onThreatQueryKeyChange = useCallback((key: ThreatQueryKey | null) => {
    setQueryKey(key);
  }, []);

  return (
    <View style={styles.root}>
      <MapScreen onThreatQueryKeyChange={onThreatQueryKeyChange} />
      {/* Dev-facing status strip until Milestone 3 wires real threat fetching */}
      {queryKey ? (
        <View
          pointerEvents="none"
          style={[styles.status, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Text style={[styles.statusText, { color: colors.textSecondary }]}>
            Ready to fetch · {queryKey.radiusMeters} m · {queryKey.lat.toFixed(4)},{' '}
            {queryKey.lng.toFixed(4)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  status: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 24,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  statusText: {
    fontSize: 12,
    textAlign: 'center',
  },
});
