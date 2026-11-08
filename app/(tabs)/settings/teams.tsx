import * as Clipboard from 'expo-clipboard';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useAuthStore } from '@/features/auth/authStore';
import {
  createTeam,
  fetchTeamMembers,
  joinTeam,
  leaveTeam,
  regenerateInviteCode,
  removeMember,
  setMemberRole,
  setTeamAsset,
} from '@/features/teams/api';
import { inviteCodeSchema, teamNameSchema } from '@/features/teams/validators';
import { TeamDeviceList } from '@/features/devices/TeamDeviceList';
import { MemberBadge } from '@/features/teams/MemberBadge';
import { canEditTeamAsset, memberDisplayName } from '@/features/teams/memberIdentity';
import { useTeamsBootstrap } from '@/features/teams/useTeams';
import { useTeamStore } from '@/store/teamStore';
import { useThemeColors } from '@/theme/useThemeColors';
import type { TeamMember, TeamRole } from '@/types/team';

export default function TeamsScreen() {
  const colors = useThemeColors();
  const user = useAuthStore((s) => s.user);
  const { teams, refetch, isLoading } = useTeamsBootstrap();
  const activeTeamId = useTeamStore((s) => s.activeTeamId);
  const setActiveTeamId = useTeamStore((s) => s.setActiveTeamId);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [invite, setInvite] = useState<string | null>(null);

  const active = teams.find((t) => t.id === activeTeamId) ?? null;
  const myRole =
    (members.find((m) => m.user_id === user?.id)?.role as TeamRole | undefined) ?? null;
  const assetUserId = active?.asset_user_id ?? null;
  const canEditAsset = canEditTeamAsset(myRole);

  const loadMembers = async (teamId: string) => {
    const rows = await fetchTeamMembers(teamId);
    setMembers(rows);
    const team = teams.find((t) => t.id === teamId);
    setInvite(team?.invite_code ?? null);
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}
    >
      <Text style={[styles.title, { color: colors.text }]}>Teams</Text>
      {isLoading ? <ActivityIndicator color={colors.tint} /> : null}
      {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}

      {!user ? <Text style={{ color: colors.textSecondary }}>Sign in to manage teams.</Text> : null}

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Create team</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Team name"
          placeholderTextColor={colors.textSecondary}
          style={[styles.input, { borderColor: colors.border, color: colors.text }]}
        />
        <Pressable
          disabled={busy}
          style={[styles.btn, { backgroundColor: colors.tint }]}
          onPress={() => {
            setBusy(true);
            setError(null);
            try {
              const parsed = teamNameSchema.parse(name);
              void createTeam(parsed)
                .then((team) => {
                  setActiveTeamId(team.id);
                  setName('');
                  refetch();
                  return loadMembers(team.id);
                })
                .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Create failed'))
                .finally(() => setBusy(false));
            } catch (e) {
              setBusy(false);
              setError(e instanceof Error ? e.message : 'Invalid name');
            }
          }}
        >
          <Text style={styles.btnText}>Create</Text>
        </Pressable>
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Join with invite code</Text>
        <TextInput
          value={code}
          onChangeText={setCode}
          autoCapitalize="characters"
          placeholder="INVITECODE"
          placeholderTextColor={colors.textSecondary}
          style={[styles.input, { borderColor: colors.border, color: colors.text }]}
        />
        <Pressable
          disabled={busy}
          style={[styles.btn, { backgroundColor: colors.tint }]}
          onPress={() => {
            setBusy(true);
            setError(null);
            try {
              const parsed = inviteCodeSchema.parse(code);
              void joinTeam(parsed)
                .then((team) => {
                  setActiveTeamId(team.id);
                  setCode('');
                  refetch();
                  return loadMembers(team.id);
                })
                .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Join failed'))
                .finally(() => setBusy(false));
            } catch (e) {
              setBusy(false);
              setError(e instanceof Error ? e.message : 'Invalid code');
            }
          }}
        >
          <Text style={styles.btnText}>Join</Text>
        </Pressable>
      </View>

      <Text style={[styles.cardTitle, { color: colors.text }]}>Your teams</Text>
      {teams.length === 0 ? (
        <Text style={{ color: colors.textSecondary }}>You are not on a team yet.</Text>
      ) : (
        teams.map((team) => (
          <Pressable
            key={team.id}
            onPress={() => {
              setActiveTeamId(team.id);
              void loadMembers(team.id);
            }}
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: team.id === activeTeamId ? colors.tint : colors.border,
                borderWidth: team.id === activeTeamId ? 2 : 1,
              },
            ]}
          >
            <Text style={{ color: colors.text, fontWeight: '800' }}>{team.name}</Text>
            <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
              {team.id === activeTeamId ? 'Active' : 'Tap to open'}
            </Text>
          </Pressable>
        ))
      )}

      {active ? (
        <View
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Text style={[styles.cardTitle, { color: colors.text }]}>Settings · {active.name}</Text>
          <Text style={{ color: colors.textSecondary }}>
            Invite code: {invite ?? active.invite_code}
          </Text>
          <View style={styles.row}>
            <Pressable
              style={[styles.smallBtn, { borderColor: colors.border }]}
              onPress={() => void Clipboard.setStringAsync(invite ?? active.invite_code)}
            >
              <Text style={{ color: colors.text, fontWeight: '700' }}>Copy</Text>
            </Pressable>
            <Pressable
              style={[styles.smallBtn, { borderColor: colors.border }]}
              onPress={() => {
                const text = `Join my SafeRadius team with code ${invite ?? active.invite_code}`;
                void Sharing.isAvailableAsync().then((ok) => {
                  if (ok) {
                    // Sharing API expects a file URI on some platforms; fall back to clipboard
                    void Clipboard.setStringAsync(text);
                  } else {
                    void Clipboard.setStringAsync(text);
                  }
                });
              }}
            >
              <Text style={{ color: colors.text, fontWeight: '700' }}>Share</Text>
            </Pressable>
            {myRole === 'owner' || myRole === 'admin' ? (
              <Pressable
                style={[styles.smallBtn, { borderColor: colors.border }]}
                onPress={() => {
                  void regenerateInviteCode(active.id)
                    .then((c) => {
                      setInvite(c);
                      refetch();
                    })
                    .catch((e: unknown) =>
                      setError(e instanceof Error ? e.message : 'Regenerate failed'),
                    );
                }}
              >
                <Text style={{ color: colors.text, fontWeight: '700' }}>Regenerate</Text>
              </Pressable>
            ) : null}
          </View>

          <Text style={[styles.cardTitle, { color: colors.text, marginTop: 8 }]}>Members</Text>
          {canEditAsset ? <TeamDeviceList teamId={active.id} members={members} /> : null}
          {members.map((m) => {
            const name = memberDisplayName(m.profiles?.display_name, m.user_id);
            const isAsset = m.user_id === assetUserId;
            return (
              <View
                key={m.user_id}
                style={styles.memberRow}
                accessible
                accessibilityLabel={`${isAsset ? 'Team asset. ' : ''}${name}, ${m.role}. Shown with a colored initial.`}
              >
                <MemberBadge
                  userId={m.user_id}
                  displayName={m.profiles?.display_name}
                  isAsset={isAsset}
                  size={36}
                />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: '700' }}>{name}</Text>
                  <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                    {m.role}
                    {isAsset ? ' · team asset' : ''}
                  </Text>
                </View>
                {canEditAsset ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      isAsset ? `Clear team asset for ${name}` : `Mark ${name} as the team asset`
                    }
                    onPress={() => {
                      const next = isAsset ? null : m.user_id;
                      void setTeamAsset(active.id, next)
                        .then((team) => {
                          const current = useTeamStore.getState().teams;
                          useTeamStore
                            .getState()
                            .setTeams(
                              current.map((row) =>
                                row.id === team.id
                                  ? { ...row, asset_user_id: team.asset_user_id ?? null }
                                  : row,
                              ),
                            );
                          refetch();
                        })
                        .catch((e: unknown) =>
                          setError(
                            e instanceof Error ? e.message : 'Could not save the team asset',
                          ),
                        );
                    }}
                  >
                    <Text style={{ color: colors.tint, fontWeight: '700' }}>
                      {isAsset ? 'Clear asset' : 'Mark asset'}
                    </Text>
                  </Pressable>
                ) : null}
                {myRole === 'owner' && m.user_id !== user?.id ? (
                  <Pressable
                    onPress={() =>
                      void setMemberRole(
                        active.id,
                        m.user_id,
                        m.role === 'admin' ? 'member' : 'admin',
                      )
                        .then(() => loadMembers(active.id))
                        .catch((e: unknown) =>
                          setError(e instanceof Error ? e.message : 'Role change failed'),
                        )
                    }
                  >
                    <Text style={{ color: colors.tint, fontWeight: '700' }}>
                      {m.role === 'admin' ? 'Make member' : 'Make admin'}
                    </Text>
                  </Pressable>
                ) : null}
                {myRole === 'owner' && m.role !== 'owner' && m.user_id !== user?.id ? (
                  <Pressable
                    onPress={() =>
                      void setMemberRole(active.id, m.user_id, 'owner')
                        .then(() => loadMembers(active.id))
                        .catch((e: unknown) =>
                          setError(e instanceof Error ? e.message : 'Transfer failed'),
                        )
                    }
                  >
                    <Text style={{ color: colors.tint, fontWeight: '700' }}>Transfer owner</Text>
                  </Pressable>
                ) : null}
                {(myRole === 'owner' || myRole === 'admin') &&
                m.user_id !== user?.id &&
                m.role !== 'owner' &&
                !(myRole === 'admin' && m.role === 'admin') ? (
                  <Pressable
                    onPress={() =>
                      void removeMember(active.id, m.user_id)
                        .then(() => loadMembers(active.id))
                        .catch((e: unknown) =>
                          setError(e instanceof Error ? e.message : 'Remove failed'),
                        )
                    }
                  >
                    <Text style={{ color: colors.danger, fontWeight: '700' }}>Remove</Text>
                  </Pressable>
                ) : null}
              </View>
            );
          })}

          <Pressable
            style={[styles.btn, { borderColor: colors.danger, borderWidth: 1, marginTop: 8 }]}
            onPress={() => {
              void leaveTeam(active.id)
                .then(() => {
                  refetch();
                  setMembers([]);
                })
                .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Leave failed'));
            }}
          >
            <Text style={{ color: colors.danger, fontWeight: '700' }}>Leave team</Text>
          </Pressable>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 24, fontWeight: '800' },
  card: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 8 },
  cardTitle: { fontSize: 16, fontWeight: '800' },
  input: {
    borderWidth: 1,
    borderRadius: 10,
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
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  smallBtn: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    alignItems: 'center',
    paddingVertical: 8,
  },
});
