import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { bostonMapDataAsOfNote } from '@/features/threats/bostonAsOf';
import { useThemeColors } from '@/theme/useThemeColors';
import type { SourceFreshnessRow } from '@/types/threat';
import { formatTimeAgo } from '@/utils/time';

type Props = {
  visible: boolean;
  rows: SourceFreshnessRow[];
  onClose: () => void;
};

export function FreshnessSheet({ visible, rows, onClose }: Props) {
  const colors = useThemeColors();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: colors.overlay }]}>
        <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
          <Text style={[styles.title, { color: colors.text }]}>Source freshness</Text>
          <ScrollView style={{ maxHeight: 360 }}>
            {rows.length === 0 ? (
              <Text style={{ color: colors.textSecondary }}>No source data yet.</Text>
            ) : (
              rows.map((row) => {
                const bostonAsOf =
                  row.providerId === 'boston-open-data' ? bostonMapDataAsOfNote([], [row]) : null;
                return (
                  <View
                    key={row.providerId}
                    style={[styles.row, { borderBottomColor: colors.border }]}
                  >
                    <Text style={[styles.name, { color: colors.text }]}>{row.displayName}</Text>
                    <Text style={{ color: colors.textSecondary }}>
                      {row.newestRecordAt ? formatTimeAgo(row.newestRecordAt) : row.status}
                      {row.error ? ` · ${row.error}` : ''}
                    </Text>
                    {bostonAsOf ? (
                      <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                        {bostonAsOf}
                      </Text>
                    ) : null}
                  </View>
                );
              })
            )}
          </ScrollView>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            style={[styles.close, { backgroundColor: colors.tint }]}
          >
            <Text style={styles.closeText}>Close</Text>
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
    gap: 12,
  },
  title: { fontSize: 18, fontWeight: '800' },
  row: { paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, gap: 4 },
  name: { fontWeight: '700' },
  close: {
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: { color: '#fff', fontWeight: '700' },
});
