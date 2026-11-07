import { StyleSheet, Text, View } from 'react-native';

import { SOURCE_LEGEND_ITEMS, SOURCE_STYLES } from '@/theme/sourceStyles';
import { useThemeColors } from '@/theme/useThemeColors';

type Props = {
  compact?: boolean;
};

export function SourceLegend({ compact = false }: Props) {
  const colors = useThemeColors();
  const schemeDark = colors.background === '#0B1220';

  return (
    <View
      accessibilityRole="summary"
      style={[
        styles.wrap,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
      ]}
    >
      {!compact ? <Text style={[styles.title, { color: colors.text }]}>Source legend</Text> : null}
      {SOURCE_LEGEND_ITEMS.map((item) => {
        const style = SOURCE_STYLES[item.kind];
        return (
          <View key={item.kind} style={styles.row}>
            <View
              style={[
                styles.swatch,
                item.shape === 'circle' && styles.circle,
                item.shape === 'diamond' && styles.diamond,
                item.shape === 'pin' && styles.pin,
                { backgroundColor: item.color },
              ]}
            />
            <Text
              style={{
                color: schemeDark ? style.legendTextDark : style.legendTextLight,
                fontSize: 13,
                flex: 1,
              }}
            >
              {item.label} · {item.shape}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  title: { fontWeight: '700', fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 28 },
  swatch: { width: 14, height: 14 },
  circle: { borderRadius: 99 },
  diamond: { transform: [{ rotate: '45deg' }], borderRadius: 2 },
  pin: { borderRadius: 2, height: 16, width: 12 },
});
