import {
  ANDROID_MAPS_KEY_MISSING_COPY,
  ANDROID_MAPS_KEY_MISSING_DEV_LOG,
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

  it('shows friendly copy testers can act on', () => {
    expect(ANDROID_MAPS_KEY_MISSING_COPY).toContain('Teams, chat, and Settings still work');
    expect(ANDROID_MAPS_KEY_MISSING_COPY).not.toContain('EXPO_PUBLIC_GOOGLE_MAPS_API_KEY');
    expect(ANDROID_MAPS_KEY_MISSING_COPY).not.toContain('.env');
    expect(ANDROID_MAPS_KEY_MISSING_COPY).not.toContain('rebuild');
  });

  it('keeps rebuild detail in the developer log string', () => {
    expect(ANDROID_MAPS_KEY_MISSING_DEV_LOG).toContain('EXPO_PUBLIC_GOOGLE_MAPS_API_KEY');
    expect(ANDROID_MAPS_KEY_MISSING_DEV_LOG).toContain('EAS preview');
  });
});
