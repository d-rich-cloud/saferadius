/**
 * Android Google MapView throws if the native manifest has no Maps SDK key.
 * The key is read from EXPO_PUBLIC_GOOGLE_MAPS_API_KEY at build time.
 * iOS uses Apple Maps and does not need this key.
 */
export const ANDROID_MAPS_KEY_MISSING_COPY =
  'This Android build has no Google Maps SDK key, so the map is not shown. Add EXPO_PUBLIC_GOOGLE_MAPS_API_KEY to the gitignored .env file, then rebuild the Android app. Teams, chat, and Settings still work.';

export function canMountNativeMap(
  platform: string,
  googleMapsApiKey: string | undefined | null,
): boolean {
  if (platform !== 'android') return true;
  return typeof googleMapsApiKey === 'string' && googleMapsApiKey.trim().length > 0;
}
