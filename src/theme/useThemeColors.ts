import { useColorScheme } from 'react-native';

import { useSettingsStore } from '@/store/settingsStore';
import { colors, type ThemeColors } from '@/theme/colors';

export function useThemeColors(): ThemeColors {
  const system = useColorScheme();
  const appearance = useSettingsStore((s) => s.appearance);

  if (appearance === 'night') return colors.night;
  if (appearance === 'light') return colors.light;
  if (appearance === 'dark') return colors.dark;
  return colors[system === 'dark' ? 'dark' : 'light'];
}
