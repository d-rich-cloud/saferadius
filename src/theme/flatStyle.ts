import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

/**
 * Expo Router's development Slot throws if a route's root element receives a style array.
 * Flatten before passing style to that root.
 */
export function flatStyle(style: StyleProp<ViewStyle>): ViewStyle {
  return StyleSheet.flatten(style) ?? {};
}
