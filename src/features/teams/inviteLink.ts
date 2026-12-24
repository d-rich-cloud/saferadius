import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Linking from 'expo-linking';

import { inviteCodeSchema } from '@/features/teams/validators';

export const PENDING_INVITE_KEY = 'saferadius.pendingInviteCode';
export const TEAM_ONBOARDING_SKIPPED_KEY = 'saferadius.teamOnboarding.skippedNoInvite';

/** Shareable deep link: saferadius://join?code=ABCD1234 */
export function buildTeamInviteUrl(code: string): string {
  const normalized = inviteCodeSchema.parse(code);
  return Linking.createURL('join', {
    queryParams: { code: normalized },
  });
}

export function inviteShareMessage(code: string): string {
  const normalized = inviteCodeSchema.parse(code);
  const link = buildTeamInviteUrl(normalized);
  return [
    `Join my SafeRadius team with this code: ${normalized}`,
    '',
    'How to join:',
    '1. Open SafeRadius and sign in',
    '2. Go to Settings → Teams',
    '3. Enter the invite code above and tap Join',
    '',
    `If this link opens SafeRadius on your phone: ${link}`,
  ].join('\n');
}

/**
 * Extract an invite code from a deep link.
 * Accepts saferadius://join?code=…, …/join?code=…, and join/CODE path forms.
 */
export function parseInviteCodeFromUrl(url: string): string | null {
  try {
    const parsed = Linking.parse(url);
    const fromQuery = firstQueryValue(parsed.queryParams?.code);
    if (fromQuery) {
      return tryNormalizeInvite(fromQuery);
    }

    const path = (parsed.path ?? '').replace(/^\//, '');
    const parts = path.split('/').filter(Boolean);
    if (parts[0]?.toLowerCase() === 'join' && parts[1]) {
      return tryNormalizeInvite(parts[1]);
    }

    // saferadius://join/CODE or join?code=… (host = join)
    if ((parsed.hostname ?? '').toLowerCase() === 'join') {
      const hostQuery = firstQueryValue(parsed.queryParams?.code);
      if (hostQuery) return tryNormalizeInvite(hostQuery);
      if (parts[0] && parts[0].toLowerCase() !== 'join') {
        return tryNormalizeInvite(parts[0]);
      }
    }
  } catch {
    return null;
  }
  return null;
}

export async function readPendingInviteCode(): Promise<string | null> {
  const raw = await AsyncStorage.getItem(PENDING_INVITE_KEY);
  if (!raw) return null;
  return tryNormalizeInvite(raw);
}

export async function writePendingInviteCode(code: string): Promise<string> {
  const normalized = inviteCodeSchema.parse(code);
  await AsyncStorage.setItem(PENDING_INVITE_KEY, normalized);
  return normalized;
}

export async function clearPendingInviteCode(): Promise<void> {
  await AsyncStorage.removeItem(PENDING_INVITE_KEY);
}

/** Persist invite from a URL when valid; returns the code or null. */
export async function captureInviteFromUrl(url: string): Promise<string | null> {
  const code = parseInviteCodeFromUrl(url);
  if (!code) return null;
  await writePendingInviteCode(code);
  return code;
}

export async function readTeamOnboardingSkipped(): Promise<boolean> {
  return (await AsyncStorage.getItem(TEAM_ONBOARDING_SKIPPED_KEY)) === '1';
}

export async function writeTeamOnboardingSkipped(): Promise<void> {
  await AsyncStorage.setItem(TEAM_ONBOARDING_SKIPPED_KEY, '1');
}

function tryNormalizeInvite(raw: string): string | null {
  try {
    return inviteCodeSchema.parse(raw);
  } catch {
    return null;
  }
}

function firstQueryValue(value: string | string[] | undefined): string | null {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (Array.isArray(value) && typeof value[0] === 'string') return value[0].trim();
  return null;
}
