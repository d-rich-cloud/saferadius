import { publishInitialFix } from '@/features/location/initialFix';

describe('publishInitialFix', () => {
  it('shows a cached fix while the fresh reading is still pending', async () => {
    const seen: number[] = [];
    let release: (value: {
      coords: { latitude: number; longitude: number; accuracy: number | null };
      timestamp: number;
    }) => void = () => undefined;
    const current = new Promise<{
      coords: { latitude: number; longitude: number; accuracy: number | null };
      timestamp: number;
    }>((resolve) => {
      release = resolve;
    });

    const pending = publishInitialFix({
      getLastKnown: async () => ({
        coords: { latitude: 41.88, longitude: -87.63, accuracy: 5 },
        timestamp: 10,
      }),
      getCurrent: () => current,
      onFix: (fix) => seen.push(fix.latitude),
    });

    await Promise.resolve();
    await Promise.resolve();
    expect(seen).toEqual([41.88]);

    release({
      coords: { latitude: 41.89, longitude: -87.64, accuracy: 4 },
      timestamp: 20,
    });
    await pending;
    expect(seen).toEqual([41.88, 41.89]);
  });
});
