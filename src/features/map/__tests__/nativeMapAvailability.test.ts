import {
  ANDROID_MAPS_KEY_MISSING_COPY,
  canMountNativeMap,
} from '@/features/map/nativeMapAvailability';

describe('canMountNativeMap', () => {
  it('allows iOS without a Google Maps key', () => {
    expect(canMountNativeMap('ios', undefined)).toBe(true);
    expect(canMountNativeMap('ios', '')).toBe(true);
  });

  it('blocks Android when the Maps SDK key is missing or blank', () => {
    expect(canMountNativeMap('android', undefined)).toBe(false);
    expect(canMountNativeMap('android', null)).toBe(false);
    expect(canMountNativeMap('android', '')).toBe(false);
    expect(canMountNativeMap('android', '   ')).toBe(false);
  });

  it('allows Android when a Maps SDK key is configured', () => {
    expect(canMountNativeMap('android', 'configured')).toBe(true);
  });

  it('names the env var the rebuild needs', () => {
    expect(ANDROID_MAPS_KEY_MISSING_COPY).toContain('EXPO_PUBLIC_GOOGLE_MAPS_API_KEY');
    expect(ANDROID_MAPS_KEY_MISSING_COPY).toContain('rebuild');
  });
});
