import { useColorScheme } from 'react-native';

import { colors, type ThemeColors } from '@/theme/colors';

export function useThemeColors(): ThemeColors {
  const scheme = useColorScheme();
  return colors[scheme === 'dark' ? 'dark' : 'light'];
}
