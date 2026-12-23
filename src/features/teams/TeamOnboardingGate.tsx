import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { DISCLAIMER_VERSION } from '@/constants/disclaimer';
import { useAuthStore } from '@/features/auth/authStore';
import { fetchMyProfile, joinTeam } from '@/features/teams/api';
import {
  clearPendingInviteCode,
  readPendingInviteCode,
  readTeamOnboardingSkipped,
  writePendingInviteCode,
  writeTeamOnboardingSkipped,
} from '@/features/teams/inviteLink';
import { inviteCodeSchema } from '@/features/teams/validators';
import { useTeamsBootstrap } from '@/features/teams/useTeams';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useTeamStore } from '@/store/teamStore';
import { useThemeColors } from '@/theme/useThemeColors';

const DISCLAIMER_LOCAL_KEY = 'saferadius.disclaimer.acceptedVersion';

/**
 * After disclaimer (+ display name when signed in), nudge testers to sign in
 * and/or join via a pending invite deep link, or create/join when they have
 * no team yet. Dismissible when there is no pending invite.
 */
export function TeamOnboardingGate({ children }: { children: ReactNode }) {
  const colors = useThemeColors();
  const ready = useAuthStore((s) => s.ready);
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();
  const { teams, refetch, isLoading } = useTeamsBootstrap();
  const setActiveTeamId = useTeamStore((s) => s.setActiveTeamId);

  const [codeDraft, setCodeDraft] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const disclaimerOk = useQuery({
    queryKey: ['disclaimer-local', DISCLAIMER_VERSION],
    enabled: ready,
    queryFn: async () => (await AsyncStorage.getItem(DISCLAIMER_LOCAL_KEY)) === DISCLAIMER_VERSION,
  });

  const pendingQuery = useQuery({
    queryKey: ['pending-invite'],
    enabled: ready,
    queryFn: readPendingInviteCode,
  });

  const skippedQuery = useQuery({
    queryKey: ['team-onboarding-skipped'],
    enabled: ready,
    queryFn: readTeamOnboardingSkipped,
  });

  const profileQuery = useQuery({
    queryKey: ['my-profile', user?.id],
    enabled: ready && Boolean(user) && isSupabaseConfigured(),
    queryFn: fetchMyProfile,
  });

  const pending = pendingQuery.data;
  const code = codeDraft ?? pending ?? '';
  const hasTeams = teams.length > 0;
  const hasDisplayName = Boolean(profileQuery.data?.display_name?.trim());
  const disclaimerAccepted = disclaimerOk.data === true;
  const skippedNoInvite = skippedQuery.data === true;

  const showSignedOutInvite =
    ready && disclaimerAccepted && !user && Boolean(pending) && isSupabaseConfigured();

  const showSignedOutNoInvite =
    ready && disclaimerAccepted && !user && !pending && !skippedNoInvite && isSupabaseConfigured();

  const showJoin =
    ready &&
    disclaimerAccepted &&
    Boolean(user) &&
    hasDisplayName &&
    isSupabaseConfigured() &&
    !isLoading &&
    (Boolean(pending) || (!hasTeams && !skippedNoInvite));

  const visible = showSignedOutInvite || showSignedOutNoInvite || showJoin;

  return (
    <>
      {children}
      <Modal visible={visible} animationType="slide">
        <View style={[styles.wrap, { backgroundColor: colors.background }]}>
          {showSignedOutInvite || showSignedOutNoInvite ? (
            <>
              <Text style={[styles.title, { color: colors.text }]}>
                {pending ? "You're invited" : 'Sign in to join a team'}
              </Text>
              <Text style={{ color: colors.textSecondary, lineHeight: 22 }}>
                {pending ? (
                  <>
                    Open SafeRadius with invite code{' '}
                    <Text style={{ fontWeight: '800', color: colors.text }}>{pending}</Text>. Sign
                    in or create an account, then we&apos;ll help you join the team.
                  </>
                ) : (
                  'Create an account or sign in, then join with an invite code or create a team in Settings → Teams.'
                )}
              </Text>
              <Pressable
                style={[styles.btn, { backgroundColor: colors.tint }]}
                accessibilityRole="button"
                accessibilityLabel="Sign in or create account"
                onPress={() => router.push('/settings/sign-in')}
              >
                <Text style={styles.btnText}>Sign in or create account</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  if (pending) {
                    void clearPendingInviteCode().then(() =>
                      queryClient.invalidateQueries({ queryKey: ['pending-invite'] }),
                    );
                  } else {
                    void writeTeamOnboardingSkipped().then(() =>
                      queryClient.invalidateQueries({ queryKey: ['team-onboarding-skipped'] }),
                    );
                  }
                }}
              >
                <Text
                  style={{ color: colors.textSecondary, fontWeight: '700', textAlign: 'center' }}
                >
                  {pending ? 'Not now' : 'Later'}
                </Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={[styles.title, { color: colors.text }]}>
                {pending ? 'Join your team' : 'Join or create a team'}
              </Text>
              <Text style={{ color: colors.textSecondary, lineHeight: 22 }}>
                {pending
                  ? 'Confirm the invite code from your link, then join.'
                  : 'Team chat and live location need an active team. Enter an invite code from a teammate, or create one in Teams.'}
              </Text>
              <TextInput
                value={code}
                onChangeText={setCodeDraft}
                autoCapitalize="characters"
                autoCorrect={false}
                placeholder="INVITECODE"
                placeholderTextColor={colors.textSecondary}
                style={[styles.input, { borderColor: colors.border, color: colors.text }]}
                accessibilityLabel="Team invite code"
              />
              {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
              {busy ? <ActivityIndicator color={colors.tint} /> : null}
              <Pressable
                disabled={busy}
                style={[styles.btn, { backgroundColor: colors.tint, opacity: busy ? 0.7 : 1 }]}
                accessibilityRole="button"
                accessibilityLabel="Join team"
                onPress={() => {
                  setError(null);
                  setBusy(true);
                  try {
                    const parsed = inviteCodeSchema.parse(code);
                    void writePendingInviteCode(parsed)
                      .then(() => joinTeam(parsed))
                      .then((team) => {
                        setActiveTeamId(team.id);
                        void clearPendingInviteCode();
                        void queryClient.invalidateQueries({ queryKey: ['pending-invite'] });
                        refetch();
                      })
                      .catch((e: unknown) =>
                        setError(e instanceof Error ? e.message : 'Could not join team'),
                      )
                      .finally(() => setBusy(false));
                  } catch (e) {
                    setBusy(false);
                    setError(e instanceof Error ? e.message : 'Invalid invite code');
                  }
                }}
              >
                <Text style={styles.btnText}>Join team</Text>
              </Pressable>
              {!pending ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push('/settings/teams')}
                >
                  <Text style={{ color: colors.tint, fontWeight: '800', textAlign: 'center' }}>
                    Create a team instead
                  </Text>
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  if (pending) {
                    void clearPendingInviteCode().then(() =>
                      queryClient.invalidateQueries({ queryKey: ['pending-invite'] }),
                    );
                  } else {
                    void writeTeamOnboardingSkipped().then(() =>
                      queryClient.invalidateQueries({ queryKey: ['team-onboarding-skipped'] }),
                    );
                  }
                }}
              >
                <Text
                  style={{ color: colors.textSecondary, fontWeight: '700', textAlign: 'center' }}
                >
                  {pending ? 'Dismiss invite' : 'Later'}
                </Text>
              </Pressable>
            </>
          )}
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: 24, justifyContent: 'center', gap: 14 },
  title: { fontSize: 24, fontWeight: '800' },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    minHeight: 48,
    paddingHorizontal: 12,
  },
  btn: {
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { color: '#fff', fontWeight: '700' },
});
