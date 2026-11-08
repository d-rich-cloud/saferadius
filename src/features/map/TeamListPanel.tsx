import { BottomSheetFlatList } from '@gorhom/bottom-sheet';
import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { TeamChatPanel } from '@/features/chat/TeamChatPanel';
import { MemberBadge } from '@/features/teams/MemberBadge';
import { memberDisplayName } from '@/features/teams/memberIdentity';
import { useAuthStore } from '@/features/auth/authStore';
import { resolveTeamReport } from '@/features/threats/providers/teamReportsProvider';
import { useTeamStore } from '@/store/teamStore';
import { colorForIncident, labelForKind } from '@/theme/sourceStyles';
import { flatStyle } from '@/theme/flatStyle';
import { useThemeColors } from '@/theme/useThemeColors';
import type { ThreatIncident } from '@/types/threat';
import { formatTimeAgo } from '@/utils/time';

type Props = {
  teamReports: ThreatIncident[];
  peekOnly?: boolean;
  onResolved?: () => void;
  chatVisible?: boolean;
  unreadCount?: number;
  onOpenCard?: (lat: number, lng: number) => void;
  /**
   * Map sheet: this panel is the sheet scroller. Web leaves it false and
   * uses a FlatList because the parent is not a scroll view.
   */
  sheetScroll?: boolean;
  /** Bounds the expanded sheet chat so the composer stays on screen. */
  panelHeight?: number;
};

export function TeamListPanel({
  teamReports,
  peekOnly,
  onResolved,
  chatVisible = true,
  unreadCount = 0,
  onOpenCard,
  sheetScroll = false,
  panelHeight,
}: Props) {
  const colors = useThemeColors();
  const teamId = useTeamStore((s) => s.activeTeamId);
  const teams = useTeamStore((s) => s.teams);
  const members = useTeamStore((s) => s.members);
  const setActiveTeamId = useTeamStore((s) => s.setActiveTeamId);
  const removedNotice = useTeamStore((s) => s.removedNotice);
  const setRemovedNotice = useTeamStore((s) => s.setRemovedNotice);
  const user = useAuthStore((s) => s.user);
  const assetUserId = teams.find((team) => team.id === teamId)?.asset_user_id ?? null;
  const activeName = teams.find((t) => t.id === teamId)?.name ?? teamId ?? 'None';

  if (peekOnly) {
    return (
      <Text style={{ color: colors.text, fontWeight: '700' }}>
        {teamReports.length} report{teamReports.length === 1 ? '' : 's'}
        {unreadCount > 0 ? ` · ${unreadCount} unread` : ''}
      </Text>
    );
  }

  if (!teamId) {
    return (
      <View style={{ gap: 10 }}>
        <Text style={[styles.title, { color: colors.text }]}>No active team</Text>
        <Text style={{ color: colors.textSecondary }}>
          Create a team or join with an invite code to share reports and chat.
        </Text>
        <Link href="/settings/teams" asChild>
          <Pressable
            style={flatStyle([styles.btn, { backgroundColor: colors.tint }])}
            accessibilityRole="button"
          >
            <Text style={styles.btnText}>Create or join a team</Text>
          </Pressable>
        </Link>
      </View>
    );
  }

  const header = (
    <View style={{ gap: 12, paddingBottom: 8 }}>
      {removedNotice ? (
        <Pressable
          onPress={() => setRemovedNotice(null)}
          style={[styles.notice, { backgroundColor: colors.warning }]}
        >
          <Text style={{ color: '#fff', fontWeight: '700' }}>{removedNotice} (tap to dismiss)</Text>
        </Pressable>
      ) : null}

      <View style={styles.rowBetween}>
        <Text style={[styles.title, { color: colors.text }]}>{activeName}</Text>
        <Link href="/settings/teams" asChild>
          <Pressable accessibilityRole="button">
            <Text style={{ color: colors.tint, fontWeight: '700' }}>Teams</Text>
          </Pressable>
        </Link>
      </View>

      {teams.length > 1 ? (
        <View style={styles.switcher}>
          {teams.map((t) => (
            <Pressable
              key={t.id}
              onPress={() => setActiveTeamId(t.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: t.id === teamId }}
              style={[
                styles.chip,
                {
                  backgroundColor: t.id === teamId ? colors.tint : colors.background,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text
                style={{
                  color: t.id === teamId ? '#fff' : colors.text,
                  fontWeight: '700',
                  fontSize: 13,
                }}
              >
                {t.name}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {members.length > 0 ? (
        <View style={{ gap: 6 }}>
          <Text style={[styles.section, { color: colors.text }]}>Teammates</Text>
          {members.slice(0, 8).map((member) => {
            const name = memberDisplayName(member.profiles?.display_name, member.user_id);
            const isAsset = member.user_id === assetUserId;
            return (
              <View
                key={member.user_id}
                style={styles.memberLine}
                accessible
                accessibilityLabel={`${isAsset ? 'Team asset. ' : 'Teammate. '}${name}, ${member.role}`}
              >
                <MemberBadge
                  userId={member.user_id}
                  displayName={member.profiles?.display_name}
                  isAsset={isAsset}
                  size={28}
                />
                <Text style={{ color: colors.text, fontWeight: '700', flex: 1 }}>{name}</Text>
                <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                  {isAsset ? 'Asset' : member.role}
                </Text>
              </View>
            );
          })}
          <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
            The team asset is shared with everyone on this team.
          </Text>
        </View>
      ) : null}

      <Text style={[styles.section, { color: colors.text }]}>Chat</Text>
    </View>
  );

  const reports = (
    <View style={{ gap: 12, paddingTop: 8, paddingBottom: 24 }}>
      <Text style={[styles.section, { color: colors.text }]}>Active team reports</Text>
      {teamReports.length === 0 ? (
        <Text style={{ color: colors.textSecondary }}>No active team reports in this radius.</Text>
      ) : (
        teamReports.map((report) => {
          const reportId = report.id.startsWith('team:') ? report.id.slice(5) : report.id;
          return (
            <View
              key={report.id}
              style={[
                styles.row,
                { borderColor: colors.border, backgroundColor: colors.background },
              ]}
            >
              <View
                style={[
                  styles.swatch,
                  { backgroundColor: colorForIncident(report.kind, report.severity) },
                ]}
              />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ color: colors.text, fontWeight: '800' }}>{report.type}</Text>
                <Text style={{ color: colors.textSecondary }} numberOfLines={3}>
                  {report.description}
                </Text>
                <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                  {labelForKind(report.kind)} · {formatTimeAgo(report.occurredAt)}
                </Text>
                {user ? (
                  <Pressable
                    onPress={() => {
                      void resolveTeamReport(reportId).then(() => onResolved?.());
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Resolve team report"
                    style={[styles.resolve, { borderColor: colors.border }]}
                  >
                    <Text style={{ color: colors.text, fontWeight: '700' }}>Resolve</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          );
        })
      )}
    </View>
  );

  return (
    <TeamChatPanel
      teamId={teamId}
      visible={chatVisible}
      onOpenCard={onOpenCard}
      ListComponent={sheetScroll ? (BottomSheetFlatList as never) : undefined}
      topContent={header}
      bottomContent={reports}
      panelHeight={panelHeight}
    />
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 16, fontWeight: '800' },
  section: { fontSize: 15, fontWeight: '800', marginTop: 4 },
  memberLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  switcher: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  swatch: { width: 12, height: 12, borderRadius: 3, marginTop: 4 },
  resolve: {
    alignSelf: 'flex-start',
    minHeight: 44,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  btn: {
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { color: '#fff', fontWeight: '700' },
  notice: { borderRadius: 10, padding: 12 },
});
