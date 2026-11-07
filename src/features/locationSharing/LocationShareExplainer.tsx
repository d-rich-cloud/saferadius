import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import type { SharingDuration } from '@/features/locationSharing/throttle';
import { useThemeColors } from '@/theme/useThemeColors';

type Props = {
  visible: boolean;
  onCancel: () => void;
  onConfirm: (duration: SharingDuration) => void;
};

export function LocationShareExplainer({ visible, onCancel, onConfirm }: Props) {
  const colors = useThemeColors();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <View style={[styles.overlay, { backgroundColor: colors.overlay }]}>
        <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
          <Text style={[styles.title, { color: colors.text }]}>Share live location?</Text>
          <Text style={{ color: colors.textSecondary, lineHeight: 22 }}>
            Your current location is sent only to your active team while the app is open. Sharing is
            off by default. No background tracking in this version. You can stop anytime from the
            header pill.
          </Text>
          {(['1h', '4h', 'until_off'] as SharingDuration[]).map((d) => (
            <Pressable
              key={d}
              style={[styles.btn, { backgroundColor: colors.tint }]}
              onPress={() => onConfirm(d)}
              accessibilityRole="button"
            >
              <Text style={styles.btnText}>
                {d === '1h'
                  ? 'Share for 1 hour'
                  : d === '4h'
                    ? 'Share for 4 hours'
                    : 'Until I turn it off'}
              </Text>
            </Pressable>
          ))}
          <Pressable
            style={[styles.btn, { borderColor: colors.border, borderWidth: 1 }]}
            onPress={onCancel}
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
