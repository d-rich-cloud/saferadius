/**
 * Central place for Expo public env vars.
 * Values come from `.env` via Expo CLI (`EXPO_PUBLIC_*`).
 * Never hardcode API keys in source.
 */

function readEnv(name: string): string | undefined {
  // Expo inlines only static `process.env.EXPO_PUBLIC_*` references.
  switch (name) {
    case 'EXPO_PUBLIC_SUPABASE_URL':
      return process.env.EXPO_PUBLIC_SUPABASE_URL;
    case 'EXPO_PUBLIC_SUPABASE_ANON_KEY':
      return process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
    case 'EXPO_PUBLIC_GOOGLE_MAPS_API_KEY':
      return process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
    case 'EXPO_PUBLIC_GOOGLE_PLACES_API_KEY':
      return process.env.EXPO_PUBLIC_GOOGLE_PLACES_API_KEY;
    case 'EXPO_PUBLIC_SPOTCRIME_KEY':
      return process.env.EXPO_PUBLIC_SPOTCRIME_KEY;
    case 'EXPO_PUBLIC_USE_MOCK_THREATS':
      return process.env.EXPO_PUBLIC_USE_MOCK_THREATS;
    default:
      return undefined;
  }
}

function readFlag(name: string): boolean | undefined {
  const value = readEnv(name)?.trim().toLowerCase();
  if (value === undefined || value === '') {
    return undefined;
  }
  if (value === 'true' || value === '1' || value === 'yes') {
    return true;
  }
  if (value === 'false' || value === '0' || value === 'no') {
    return false;
  }
  return undefined;
}

export const env = {
  supabaseUrl: readEnv('EXPO_PUBLIC_SUPABASE_URL'),
  supabaseAnonKey: readEnv('EXPO_PUBLIC_SUPABASE_ANON_KEY'),
  googleMapsApiKey: readEnv('EXPO_PUBLIC_GOOGLE_MAPS_API_KEY'),
  googlePlacesApiKey: readEnv('EXPO_PUBLIC_GOOGLE_PLACES_API_KEY'),
  /** SpotCrime API key — visible in the JS bundle; proxy before release. */
  spotCrimeApiKey: readEnv('EXPO_PUBLIC_SPOTCRIME_KEY'),
  /**
   * Force mock threats on/off. `undefined` means default policy:
   * enable mock in __DEV__ when no real provider covers the area.
   */
  useMockThreats: readFlag('EXPO_PUBLIC_USE_MOCK_THREATS'),
} as const;
