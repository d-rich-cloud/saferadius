import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { SharingDuration } from '@/features/locationSharing/throttle';
import { useThemeColors } from '@/theme/useThemeColors';

/**
 * Clearance for the development warning toast, which is drawn above the app
 * and does not shrink the layout. Matches React Native's LogBox notification:
 * 20pt from the bottom, 48pt tall, plus the toast margin and a gap.
 * Production builds do not show that toast.
 */
export const DEV_WARNING_BANNER_CLEARANCE = 20 + 48 + 5 + 12;

type Props = {
  visible: boolean;
  onCancel: () => void;
  onConfirm: (duration: SharingDuration) => void;
};

export function LocationShareExplainer({ visible, onCancel, onConfirm }: Props) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const paddingBottom = 18 + insets.bottom + (__DEV__ ? DEV_WARNING_BANNER_CLEARANCE : 0);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <View style={[styles.overlay, { backgroundColor: colors.overlay }]}>
        <View style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom }]}>
          <Text style={[styles.title, { color: colors.text }]}>Share live location?</Text>
          <Text style={{ color: colors.textSecondary, lineHeight: 22 }}>
            Your current location is sent only to your active team while the app is open. Sharing is
            off by default. No background tracking in this version. You can stop anytime from the
            header pill.
          </Text>
          {(['1h', '4h', 'until_off'] as SharingDuration[]).map((d) => {
            const label =
              d === '1h'
                ? 'Share for 1 hour'
                : d === '4h'
                  ? 'Share for 4 hours'
                  : 'Until I turn it off';
            return (
              <Pressable
                key={d}
                style={[styles.btn, { backgroundColor: colors.tint }]}
                onPress={() => onConfirm(d)}
                accessibilityRole="button"
                accessibilityLabel={label}
              >
                <Text style={styles.btnText}>{label}</Text>
              </Pressable>
            );
          })}
          <Pressable
            style={[styles.btn, { borderColor: colors.border, borderWidth: 1 }]}
            onPress={onCancel}
            accessibilityRole="button"
            accessibilityLabel="Not now"
          >
            <Text style={{ color: colors.text, fontWeight: '700' }}>Not now</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    padding: 18,
    gap: 10,
  },
  title: { fontSize: 20, fontWeight: '800' },
  btn: {
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { color: '#fff', fontWeight: '700' },
});
