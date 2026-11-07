import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useThemeColors } from '@/theme/useThemeColors';
import { RADIUS_OPTIONS, type RadiusOptionId } from '@/utils/radius';

type Props = {
  value: RadiusOptionId;
  onChange: (id: RadiusOptionId) => void;
};

export function RadiusSelector({ value, onChange }: Props) {
  const colors = useThemeColors();

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.container,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
      ]}
    >
      {RADIUS_OPTIONS.map((option) => {
        const selected = option.id === value;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={`Search radius ${option.label}`}
            onPress={() => onChange(option.id)}
            style={({ pressed }) => [
              styles.segment,
              selected && { backgroundColor: colors.tint },
              { opacity: pressed ? 0.9 : 1 },
            ]}
          >
            <Text
              style={[
                styles.label,
                { color: selected ? '#FFFFFF' : colors.text },
                selected && styles.labelSelected,
              ]}
              numberOfLines={1}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 14,
    padding: 4,
    gap: 4,
  },
  segment: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
  labelSelected: {
    fontWeight: '700',
  },
});
