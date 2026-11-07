/**
 * Central place for Expo public env vars.
 * Values come from `.env` via Expo CLI (`EXPO_PUBLIC_*`).
 * Never hardcode API keys in source.
 *
 * Paid provider secrets (Dataminr, Citizen, Crimeometer, SpotCrime,
 * GOOGLE_PLACES_API_KEY) live ONLY in Supabase Edge Function secrets —
 * never EXPO_PUBLIC_*.
 */

function readEnv(name: string): string | undefined {
  switch (name) {
    case 'EXPO_PUBLIC_SUPABASE_URL':
      return process.env.EXPO_PUBLIC_SUPABASE_URL;
    case 'EXPO_PUBLIC_SUPABASE_ANON_KEY':
      return process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
    case 'EXPO_PUBLIC_GOOGLE_MAPS_API_KEY':
      return process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
    case 'EXPO_PUBLIC_USE_MOCK_THREATS':
      return process.env.EXPO_PUBLIC_USE_MOCK_THREATS;
    case 'EXPO_PUBLIC_USE_INTEL_MOCKS':
      return process.env.EXPO_PUBLIC_USE_INTEL_MOCKS;
    case 'EXPO_PUBLIC_EAS_PROJECT_ID':
      return process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
    default:
      return undefined;
  }
}

function readFlag(name: string): boolean | undefined {
  const value = readEnv(name)?.trim().toLowerCase();
  if (value === undefined || value === '') return undefined;
  if (value === 'true' || value === '1' || value === 'yes') return true;
  if (value === 'false' || value === '0' || value === 'no') return false;
  return undefined;
}

export const env = {
  supabaseUrl: readEnv('EXPO_PUBLIC_SUPABASE_URL'),
  supabaseAnonKey: readEnv('EXPO_PUBLIC_SUPABASE_ANON_KEY'),
  /** Maps SDK key for the native map (not Places Nearby Search). */
  googleMapsApiKey: readEnv('EXPO_PUBLIC_GOOGLE_MAPS_API_KEY'),
  useMockThreats: readFlag('EXPO_PUBLIC_USE_MOCK_THREATS'),
  /** Client-side hint to prefer local intel mock fixtures when proxy mocks are on. */
  useIntelMocks: readFlag('EXPO_PUBLIC_USE_INTEL_MOCKS'),
  /** Required for Expo push tokens outside Expo Go (SDK 53+ Android). */
  easProjectId: readEnv('EXPO_PUBLIC_EAS_PROJECT_ID'),
} as const;
