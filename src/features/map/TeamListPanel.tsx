import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuthStore } from '@/features/auth/authStore';
import { resolveTeamReport } from '@/features/threats/providers/teamReportsProvider';
import { useTeamStore } from '@/store/teamStore';
import { colorForIncident, labelForKind } from '@/theme/sourceStyles';
import { useThemeColors } from '@/theme/useThemeColors';
import type { ThreatIncident } from '@/types/threat';
import { formatTimeAgo } from '@/utils/time';

type Props = {
  teamReports: ThreatIncident[];
  peekOnly?: boolean;
  onResolved?: () => void;
};

export function TeamListPanel({ teamReports, peekOnly, onResolved }: Props) {
  const colors = useThemeColors();
  const teamId = useTeamStore((s) => s.activeTeamId);
  const user = useAuthStore((s) => s.user);

  if (peekOnly) {
    return (
      <Text style={{ color: colors.text, fontWeight: '700' }}>
        {teamReports.length} team report{teamReports.length === 1 ? '' : 's'}
      </Text>
    );
  }

  return (
    <View style={{ gap: 10, paddingBottom: 24 }}>
      <Text style={[styles.title, { color: colors.text }]}>
        Active team: {teamId ?? 'None selected'}
      </Text>
      <Text style={{ color: colors.textSecondary }}>Team chat coming soon</Text>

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
}

const styles = StyleSheet.create({
  title: { fontSize: 16, fontWeight: '800' },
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
});
