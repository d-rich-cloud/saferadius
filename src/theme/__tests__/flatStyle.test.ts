import { StyleSheet } from 'react-native';

import { flatStyle } from '@/theme/flatStyle';

describe('flatStyle', () => {
  it('collapses a style array so Expo Router Slot will accept a route root', () => {
    const base = StyleSheet.create({
      wrap: { flex: 1, padding: 20 },
    });
    const style = flatStyle([base.wrap, { backgroundColor: '#fff' }]);
    expect(Array.isArray(style)).toBe(false);
    expect(style).toMatchObject({ flex: 1, padding: 20, backgroundColor: '#fff' });
  });
});
