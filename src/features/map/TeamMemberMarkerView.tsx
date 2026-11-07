import { memo, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Marker } from 'react-native-maps';

import { isLocationStale } from '@/features/locationSharing/throttle';
import { TEAM_MEMBER_STYLE } from '@/theme/sourceStyles';
import type { TeamLocation } from '@/types/team';
import { formatTimeAgo } from '@/utils/time';

type Props = {
  location: TeamLocation;
  displayName?: string;
  onPress?: (location: TeamLocation) => void;
};

function TeamMemberMarkerViewInner({ location, displayName, onPress }: Props) {
  const [tracks, setTracks] = useState(true);
  const stale = isLocationStale(location.updated_at);
  const initial = (displayName?.trim()?.[0] ?? '?').toUpperCase();

  useEffect(() => {
    const t = setTimeout(() => setTracks(false), 500);
    return () => clearTimeout(t);
  }, []);

  return (
    <Marker
      coordinate={{ latitude: location.latitude, longitude: location.longitude }}
      tracksViewChanges={tracks}
      onPress={() => onPress?.(location)}
      accessibilityLabel={`Teammate ${displayName ?? 'member'}, updated ${formatTimeAgo(location.updated_at)}${stale ? ', stale' : ''}`}
    >
      <View
        style={[
          styles.badge,
          {
            backgroundColor: TEAM_MEMBER_STYLE.color,
            opacity: stale ? 0.45 : 1,
            borderColor: '#fff',
          },
        ]}
      >
        <Text style={styles.initial}>{initial}</Text>
      </View>
    </Marker>
  );
}

export const TeamMemberMarkerView = memo(TeamMemberMarkerViewInner);

const styles = StyleSheet.create({
  badge: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: { color: '#fff', fontWeight: '900', fontSize: 14 },
});
