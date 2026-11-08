import { StyleSheet, Text, View } from 'react-native';

import { memberColor, memberInitial } from '@/features/teams/memberIdentity';

type Props = {
  userId: string;
  displayName?: string | null;
  isAsset?: boolean;
  size?: number;
};

/**
 * Square initial badge. The asset variant adds a flag bar.
 * It is not a circle, ring, or crosshair.
 */
export function MemberBadge({ userId, displayName, isAsset = false, size = 34 }: Props) {
  const initial = memberInitial(displayName, userId);
  return (
    <View
      style={[
        styles.badge,
        {
          width: size,
          height: size,
          backgroundColor: memberColor(userId),
        },
      ]}
    >
      {isAsset ? <View style={styles.flag} /> : null}
      <Text style={[styles.initial, { fontSize: Math.max(12, Math.round(size * 0.4)) }]}>
        {initial}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  flag: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 8,
    height: 5,
    borderTopLeftRadius: 1,
    borderBottomLeftRadius: 1,
    backgroundColor: '#FFF8E1',
  },
  initial: { color: '#fff', fontWeight: '900' },
});
