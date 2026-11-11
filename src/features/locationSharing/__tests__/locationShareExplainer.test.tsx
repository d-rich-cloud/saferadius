import TestRenderer, { act } from 'react-test-renderer';
import { StyleSheet } from 'react-native';

import {
  DEV_WARNING_BANNER_CLEARANCE,
  LocationShareExplainer,
} from '@/features/locationSharing/LocationShareExplainer';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }),
}));

describe('location share explainer', () => {
  it('keeps every duration option above the development warning banner', async () => {
    let renderer: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <LocationShareExplainer visible onCancel={() => undefined} onConfirm={() => undefined} />,
      );
    });

    const untilOff = renderer!.root.findByProps({ accessibilityLabel: 'Until I turn it off' });
    expect(untilOff.props.accessibilityRole).toBe('button');
    expect(renderer!.root.findByProps({ accessibilityLabel: 'Share for 1 hour' })).toBeTruthy();
    expect(renderer!.root.findByProps({ accessibilityLabel: 'Share for 4 hours' })).toBeTruthy();

    let paddingBottom = 0;
    let node = untilOff.parent;
    while (node) {
      paddingBottom = Math.max(
        paddingBottom,
        StyleSheet.flatten(node.props?.style)?.paddingBottom ?? 0,
      );
      node = node.parent;
    }

    expect(DEV_WARNING_BANNER_CLEARANCE).toBeGreaterThanOrEqual(20 + 48 + 5);
    expect(paddingBottom).toBeGreaterThanOrEqual(18 + 34 + DEV_WARNING_BANNER_CLEARANCE);
  });
});
