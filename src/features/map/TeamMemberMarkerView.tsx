import { memo, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Marker } from 'react-native-maps';

import { isLocationStale } from '@/features/locationSharing/throttle';
import { MemberBadge } from '@/features/teams/MemberBadge';
import { teamMemberAccessibilityLabel } from '@/features/teams/memberIdentity';
import type { TeamLocation } from '@/types/team';
import { formatTimeAgo } from '@/utils/time';

type Props = {
  location: TeamLocation;
  displayName?: string;
  isAsset?: boolean;
  onPress?: (location: TeamLocation) => void;
};

function TeamMemberMarkerViewInner({ location, displayName, isAsset = false, onPress }: Props) {
  const [tracks, setTracks] = useState(true);
  const stale = isLocationStale(location.updated_at);

  useEffect(() => {
    const t = setTimeout(() => setTracks(false), 500);
    return () => clearTimeout(t);
  }, []);

  return (
    <Marker
      coordinate={{ latitude: location.latitude, longitude: location.longitude }}
      tracksViewChanges={tracks}
      onPress={() => onPress?.(location)}
      accessibilityLabel={teamMemberAccessibilityLabel({
        displayName,
        userId: location.user_id,
        updatedLabel: formatTimeAgo(location.updated_at),
        stale,
        isAsset,
      })}
    >
      <View style={{ opacity: stale ? 0.45 : 1 }}>
        <MemberBadge userId={location.user_id} displayName={displayName} isAsset={isAsset} />
      </View>
    </Marker>
  );
}

export const TeamMemberMarkerView = memo(TeamMemberMarkerViewInner);
