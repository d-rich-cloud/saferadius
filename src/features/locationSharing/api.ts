import { getSupabase } from '@/lib/supabase';
import type { TeamLocation } from '@/types/team';

export async function upsertMyLocation(input: {
  teamId: string;
  latitude: number;
  longitude: number;
  accuracyM?: number | null;
  sharingUntil?: string | null;
}): Promise<TeamLocation> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('upsert_team_location', {
    p_team_id: input.teamId,
    p_lat: input.latitude,
    p_lng: input.longitude,
    p_accuracy_m: input.accuracyM ?? null,
    p_sharing_until: input.sharingUntil ?? null,
  });
  if (error) throw error;
  return data as TeamLocation;
}

export async function clearMyLocation(teamId: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.rpc('clear_team_location', { p_team_id: teamId });
  if (error) throw error;
}

export async function fetchTeamLocations(teamId: string): Promise<TeamLocation[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('team_locations').select('*').eq('team_id', teamId);
  if (error) throw error;
  return (data ?? []) as TeamLocation[];
}
