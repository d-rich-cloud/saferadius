import AsyncStorage from '@react-native-async-storage/async-storage';

import { useMapFilterStore } from '@/store/mapFilterStore';

describe('mapFilterStore persistence', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    useMapFilterStore.setState({
      sortMode: 'recency',
      kinds: ['official', 'realtime_intel', 'team'],
      categories: ['violent', 'property', 'disorder', 'other'],
      timeWindowHours: null,
      minSeverity: 1,
    });
  });

  it('persists sort mode and filters', async () => {
    useMapFilterStore.getState().setSortMode('distance');
    useMapFilterStore.getState().toggleKind('team');
    useMapFilterStore.getState().setTimeWindowHours(6);
    useMapFilterStore.getState().setMinSeverity(3);

    // Allow zustand persist middleware to flush
    await new Promise((r) => setTimeout(r, 50));

    const raw = await AsyncStorage.getItem('saferadius.mapFilters.v1');
    expect(raw).toBeTruthy();
    const parsed = JSON.parse(raw!) as { state: Record<string, unknown> };
    expect(parsed.state.sortMode).toBe('distance');
    expect(parsed.state.timeWindowHours).toBe(6);
    expect(parsed.state.minSeverity).toBe(3);
    expect(parsed.state.kinds).not.toContain('team');
  });
});
