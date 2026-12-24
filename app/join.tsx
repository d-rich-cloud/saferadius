import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';

import { writePendingInviteCode } from '@/features/teams/inviteLink';
import { inviteCodeSchema } from '@/features/teams/validators';

/**
 * Deep-link landing for saferadius://join?code=….
 * Stores the code for TeamOnboardingGate / Teams join, then returns home.
 */
export default function JoinDeepLinkScreen() {
  const params = useLocalSearchParams<{ code?: string | string[] }>();
  const raw = Array.isArray(params.code) ? params.code[0] : params.code;

  useEffect(() => {
    if (!raw) return;
    try {
      const normalized = inviteCodeSchema.parse(raw);
      void writePendingInviteCode(normalized);
    } catch {
      // Invalid codes are ignored; user can still type one in Teams.
    }
  }, [raw]);

  return <Redirect href="/(tabs)" />;
}
