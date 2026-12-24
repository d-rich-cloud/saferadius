/**
 * Android Google MapView throws if the native manifest has no Maps SDK key.
 * The key is read from EXPO_PUBLIC_GOOGLE_MAPS_API_KEY at build time.
 * iOS uses Apple Maps and does not need this key.
 */
export const ANDROID_MAPS_KEY_MISSING_COPY =
  'The map is not available on this phone right now. Teams, chat, and Settings still work. Ask the person who shared SafeRadius with you if you need the map.';

/** Dev-only detail. Testers cannot edit EAS env or rebuild the app. */
export const ANDROID_MAPS_KEY_MISSING_DEV_LOG =
  'Android map hidden: EXPO_PUBLIC_GOOGLE_MAPS_API_KEY was missing at build time. Add a Maps SDK for Android key to the EAS preview environment (or the local gitignored .env) and rebuild.';

export function canMountNativeMap(
  platform: string,
  googleMapsApiKey: string | undefined | null,
): boolean {
  if (platform !== 'android') return true;
  return typeof googleMapsApiKey === 'string' && googleMapsApiKey.trim().length > 0;
}
