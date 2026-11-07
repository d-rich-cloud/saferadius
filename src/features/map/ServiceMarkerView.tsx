import { memo, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Marker } from 'react-native-maps';

import { SERVICE_STYLES } from '@/theme/sourceStyles';
import type { EmergencyService } from '@/types/services';

type Props = {
  service: EmergencyService;
  onPress?: (service: EmergencyService) => void;
};

function ServiceMarkerViewInner({ service, onPress }: Props) {
  const [tracks, setTracks] = useState(true);
  const style = SERVICE_STYLES[service.type];
  const glyph =
    style.shape === 'cross'
      ? '+'
      : style.shape === 'shield'
        ? 'P'
        : style.shape === 'flame'
          ? 'F'
          : '·';

  useEffect(() => {
    const t = setTimeout(() => setTracks(false), 500);
    return () => clearTimeout(t);
  }, []);

  return (
    <Marker
      coordinate={{ latitude: service.latitude, longitude: service.longitude }}
      tracksViewChanges={tracks}
      onPress={() => onPress?.(service)}
      accessibilityLabel={`${style.label}: ${service.name}, ${Math.round(service.distanceMeters)} meters`}
    >
      <View style={[styles.badge, { backgroundColor: style.color, borderColor: '#fff' }]}>
        <Text style={styles.glyph}>{glyph}</Text>
      </View>
    </Marker>
  );
}

export const ServiceMarkerView = memo(ServiceMarkerViewInner);

const styles = StyleSheet.create({
  badge: {
    width: 28,
    height: 28,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glyph: { color: '#fff', fontWeight: '900', fontSize: 14 },
});
