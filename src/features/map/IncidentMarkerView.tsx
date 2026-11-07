import { memo, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Marker } from 'react-native-maps';

import { colorForIncident, SOURCE_STYLES } from '@/theme/sourceStyles';
import type { ThreatIncident } from '@/types/threat';
import { formatTimeAgo } from '@/utils/time';

type Props = {
  incident: ThreatIncident;
  onPress: (incident: ThreatIncident) => void;
};

function IncidentMarkerViewInner({ incident, onPress }: Props) {
  const [tracks, setTracks] = useState(true);
  const style = SOURCE_STYLES[incident.kind];
  const color = colorForIncident(incident.kind, incident.severity);
  const distance =
    incident.distanceMeters != null
      ? `${Math.round(incident.distanceMeters)} meters`
      : 'distance unknown';

  useEffect(() => {
    const t = setTimeout(() => setTracks(false), 500);
    return () => clearTimeout(t);
  }, []);

  return (
    <Marker
      coordinate={{ latitude: incident.latitude, longitude: incident.longitude }}
      tracksViewChanges={tracks}
      onPress={() => onPress(incident)}
      accessibilityLabel={`${incident.type}, ${style.label}, ${distance}, ${formatTimeAgo(incident.occurredAt)}`}
    >
      <View style={styles.wrap}>
        {style.shape === 'circle' ? (
          <View style={[styles.circle, { backgroundColor: color, borderColor: '#fff' }]} />
        ) : null}
        {style.shape === 'diamond' ? (
          <View style={[styles.diamond, { backgroundColor: color, borderColor: '#fff' }]} />
        ) : null}
        {style.shape === 'pin' ? (
          <View style={styles.pinCol}>
            <View style={[styles.pinHead, { backgroundColor: color, borderColor: '#fff' }]}>
              <Text style={styles.pinLetter}>T</Text>
            </View>
            <View style={[styles.pinStem, { borderTopColor: color }]} />
          </View>
        ) : null}
      </View>
    </Marker>
  );
}

export const IncidentMarkerView = memo(IncidentMarkerViewInner);

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center' },
  circle: {
    width: 18,
    height: 18,
    borderRadius: 99,
    borderWidth: 2,
  },
  diamond: {
    width: 16,
    height: 16,
    transform: [{ rotate: '45deg' }],
    borderWidth: 2,
    borderRadius: 2,
  },
  pinCol: { alignItems: 'center' },
  pinHead: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinLetter: { color: '#fff', fontSize: 10, fontWeight: '800' },
  pinStem: {
    width: 0,
    height: 0,
    borderLeftWidth: 5,
    borderRightWidth: 5,
    borderTopWidth: 8,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    marginTop: -1,
  },
});
