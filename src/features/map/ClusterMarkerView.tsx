import { memo, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Marker } from 'react-native-maps';

import type { MapCluster } from '@/features/map/clusterIncidents';
import { SOURCE_STYLES } from '@/theme/sourceStyles';

type Props = {
  cluster: MapCluster;
  onPress: (cluster: MapCluster) => void;
};

function ClusterMarkerViewInner({ cluster, onPress }: Props) {
  const [tracks, setTracks] = useState(true);
  const color =
    cluster.kindBucket === 'team'
      ? SOURCE_STYLES.team.severityColors[cluster.highestSeverity]
      : SOURCE_STYLES.official.severityColors[cluster.highestSeverity];

  useEffect(() => {
    const t = setTimeout(() => setTracks(false), 500);
    return () => clearTimeout(t);
  }, []);

  return (
    <Marker
      coordinate={{ latitude: cluster.latitude, longitude: cluster.longitude }}
      tracksViewChanges={tracks}
      onPress={() => onPress(cluster)}
      accessibilityLabel={`Cluster of ${cluster.count} ${cluster.kindBucket === 'team' ? 'team reports' : 'incidents'}, highest severity ${cluster.highestSeverity}`}
    >
      <View style={[styles.bubble, { backgroundColor: color, borderColor: '#fff' }]}>
        <Text style={styles.count}>{cluster.count}</Text>
      </View>
    </Marker>
  );
}

export const ClusterMarkerView = memo(ClusterMarkerViewInner);

const styles = StyleSheet.create({
  bubble: {
    minWidth: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  count: { color: '#fff', fontWeight: '800', fontSize: 13 },
});
