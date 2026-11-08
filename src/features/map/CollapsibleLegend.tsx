import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { SourceLegend } from '@/theme/SourceLegend';
import { SERVICE_LEGEND_ITEMS, SERVICE_STYLES } from '@/theme/sourceStyles';
import { useThemeColors } from '@/theme/useThemeColors';

type Props = {
  showServices?: boolean;
};

export function CollapsibleLegend({ showServices = true }: Props) {
  const colors = useThemeColors();
  const [open, setOpen] = useState(false);
  const schemeDark = colors.background === '#0B1220' || colors.background === '#1A0A0A';

  return (
    <View style={[styles.wrap, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityLabel={open ? 'Collapse map legend' : 'Expand map legend'}
        style={styles.toggle}
      >
        <Text style={{ color: colors.text, fontWeight: '800' }}>
          {open ? 'Legend ▾' : 'Legend ▸'}
        </Text>
      </Pressable>
      {open ? (
        <View style={{ gap: 8 }}>
          <SourceLegend compact />
          <View style={styles.row}>
            <View style={[styles.swatch, { backgroundColor: '#00695C', borderRadius: 3 }]} />
            <Text style={{ color: colors.text, fontSize: 13 }}>Teammate initial</Text>
          </View>
          <View style={styles.row}>
            <View style={[styles.swatch, { backgroundColor: '#1565C0', borderRadius: 2 }]} />
            <Text style={{ color: colors.text, fontSize: 13 }}>Team asset flag</Text>
          </View>
          {showServices ? (
            <View style={{ gap: 6 }}>
              <Text style={{ color: colors.textSecondary, fontWeight: '700', fontSize: 12 }}>
                Services
              </Text>
              {SERVICE_LEGEND_ITEMS.map((item) => {
                const style = SERVICE_STYLES[item.type];
                return (
                  <View key={item.type} style={styles.row}>
                    <View style={[styles.swatch, { backgroundColor: item.color }]} />
                    <Text
                      style={{
                        color: schemeDark ? style.legendTextDark : style.legendTextLight,
                        fontSize: 13,
                      }}
                    >
                      {item.label}
                    </Text>
                  </View>
                );
              })}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 8,
    maxWidth: 220,
  },
  toggle: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  swatch: { width: 12, height: 12, borderRadius: 3 },
});
