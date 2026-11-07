import type { ThreatIncident, ThreatProvider, ThreatSeverity } from '@/types/threat';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';
import { haversineMeters } from '@/utils/geo';
import { toIso } from '@/utils/time';

export type TeamReportCategory =
  'threat' | 'suspicious' | 'medical' | 'hazard' | 'all-clear' | 'other';

export type TeamReportRow = {
  id: string;
  team_id: string;
  user_id: string;
  category: TeamReportCategory;
  severity: number;
  note: string;
  latitude: number;
  longitude: number;
  created_at: string;
  expires_at: string;
  resolved_at: string | null;
  profiles?: { display_name?: string | null } | null;
};

export function createTeamReportsProvider(options: {
  teamId: string | null;
  getRows?: () => Promise<TeamReportRow[]>;
}): ThreatProvider {
  return {
    id: 'team',
    name: 'Team Reports',
    kind: 'team',
    supportsArea() {
      return Boolean(options.teamId) && isSupabaseConfigured();
    },
    async fetchIncidents({ lat, lng, radiusMeters, since }) {
      const fetchedAt = toIso(new Date());
      if (!options.teamId || !isSupabaseConfigured()) {
        return {
          providerId: 'team',
          incidents: [],
          fetchedAt,
          status: 'unsupported_area',
          error: 'not_configured',
        };
      }

      try {
        const rows = options.getRows
          ? await options.getRows()
          : await loadActiveTeamReports(options.teamId);

        const now = Date.now();
        const origin = { latitude: lat, longitude: lng };
        const incidents: ThreatIncident[] = [];

        for (const row of rows) {
          if (row.resolved_at) continue;
          if (Date.parse(row.expires_at) < now) continue;
          if (Date.parse(row.created_at) < since.getTime()) continue;

          const distanceMeters = haversineMeters(origin, {
            latitude: row.latitude,
            longitude: row.longitude,
          });
          if (distanceMeters > radiusMeters) continue;

          incidents.push(mapTeamReport(row, distanceMeters));
        }

        return {
          providerId: 'team',
          incidents,
          newestRecordAt: incidents[0]?.occurredAt,
          fetchedAt,
          status: incidents.length === 0 ? 'empty' : 'ok',
        };
      } catch (error) {
        return {
          providerId: 'team',
          incidents: [],
          fetchedAt,
          status: 'error',
          error: error instanceof Error ? error.message : 'team_reports_error',
        };
      }
    },
  };
}

export function mapTeamReport(row: TeamReportRow, distanceMeters?: number): ThreatIncident {
  const reporter = row.profiles?.display_name?.trim() || 'Teammate';
  const severity = clampSeverity(row.severity);
  return {
    id: `team:${row.id}`,
    type: row.category,
    category: teamCategoryToThreat(row.category),
    severity,
    description: `${reporter}: ${row.note}`,
    latitude: row.latitude,
    longitude: row.longitude,
    occurredAt: row.created_at,
    reportedAt: row.created_at,
    source: 'team',
    confidence: 'low',
    kind: 'team',
    distanceMeters,
  };
}

export async function loadActiveTeamReports(teamId: string): Promise<TeamReportRow[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('team_reports')
    .select(
      'id, team_id, user_id, category, severity, note, latitude, longitude, created_at, expires_at, resolved_at, profiles:user_id(display_name)',
    )
    .eq('team_id', teamId)
    .is('resolved_at', null)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(200);

  if (error) throw error;
  return (data ?? []) as TeamReportRow[];
}

export async function resolveTeamReport(reportId: string): Promise<void> {
  if (!isSupabaseConfigured()) throw new Error('Supabase not configured');
  const supabase = getSupabase();
  const { error } = await supabase
    .from('team_reports')
    .update({ resolved_at: new Date().toISOString() })
    .eq('id', reportId);
  if (error) throw error;
}

export async function createTeamReport(input: {
  teamId: string;
  category: TeamReportCategory;
  severity: ThreatSeverity;
  note: string;
  latitude: number;
  longitude: number;
}): Promise<TeamReportRow> {
  if (input.note.trim().length === 0 || input.note.length > 500) {
    throw new Error('Note must be 1–500 characters.');
  }
  const supabase = getSupabase();
  const userId = (await supabase.auth.getUser()).data.user?.id;
  if (!userId) throw new Error('Not signed in');

  const { data, error } = await supabase
    .from('team_reports')
    .insert({
      team_id: input.teamId,
      user_id: userId,
      category: input.category,
      severity: input.severity,
      note: input.note.trim(),
      latitude: input.latitude,
      longitude: input.longitude,
    })
    .select(
      'id, team_id, user_id, category, severity, note, latitude, longitude, created_at, expires_at, resolved_at',
    )
    .single();

  if (error) throw error;
  return data as TeamReportRow;
}

function clampSeverity(value: number): ThreatSeverity {
  const n = Math.round(value);
  if (n <= 1) return 1;
  if (n >= 5) return 5;
  return n as ThreatSeverity;
}

function teamCategoryToThreat(category: TeamReportCategory): ThreatIncident['category'] {
  switch (category) {
    case 'threat':
      return 'violent';
    case 'suspicious':
      return 'disorder';
    case 'hazard':
      return 'other';
    case 'medical':
      return 'other';
    case 'all-clear':
      return 'other';
    default:
      return 'other';
  }
}
