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
    case 'EXPO_PUBLIC_SPOTCRIME_API_KEY':
      return process.env.EXPO_PUBLIC_SPOTCRIME_API_KEY;
    default:
      return undefined;
  }
}

export const env = {
  supabaseUrl: readEnv('EXPO_PUBLIC_SUPABASE_URL'),
  supabaseAnonKey: readEnv('EXPO_PUBLIC_SUPABASE_ANON_KEY'),
  googleMapsApiKey: readEnv('EXPO_PUBLIC_GOOGLE_MAPS_API_KEY'),
  googlePlacesApiKey: readEnv('EXPO_PUBLIC_GOOGLE_PLACES_API_KEY'),
  spotCrimeApiKey: readEnv('EXPO_PUBLIC_SPOTCRIME_API_KEY'),
} as const;
