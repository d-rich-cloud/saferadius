import { getSupabase } from '@/lib/supabase';
import type { Profile, Team, TeamMember, TeamRole } from '@/types/team';

export async function fetchMyProfile(): Promise<Profile | null> {
  const supabase = getSupabase();
  const uid = (await supabase.auth.getUser()).data.user?.id;
  if (!uid) return null;
  const { data, error } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
  if (error) throw error;
  return data as Profile | null;
}

export async function upsertDisplayName(displayName: string): Promise<Profile> {
  const trimmed = displayName.trim();
  if (trimmed.length < 1 || trimmed.length > 40) {
    throw new Error('Display name must be 1–40 characters.');
  }
  const supabase = getSupabase();
  const uid = (await supabase.auth.getUser()).data.user?.id;
  if (!uid) throw new Error('Not signed in');
  const { data, error } = await supabase
    .from('profiles')
    .upsert({ id: uid, display_name: trimmed })
    .select('*')
    .single();
  if (error) throw error;
  return data as Profile;
}

export async function updateAvatarUrl(avatarUrl: string | null): Promise<void> {
  const supabase = getSupabase();
  const uid = (await supabase.auth.getUser()).data.user?.id;
  if (!uid) throw new Error('Not signed in');
  const { error } = await supabase.from('profiles').update({ avatar_url: avatarUrl }).eq('id', uid);
  if (error) throw error;
}

export async function fetchMyTeams(): Promise<Team[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('teams').select('*').order('created_at', {
    ascending: true,
  });
  if (error) throw error;
  return (data ?? []) as Team[];
}

export async function fetchTeamMembers(teamId: string): Promise<TeamMember[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('team_members')
    .select('team_id, user_id, role, joined_at, profiles:user_id(display_name, avatar_url)')
    .eq('team_id', teamId)
    .order('joined_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as TeamMember[];
}

export async function createTeam(name: string): Promise<Team> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('create_team', { p_name: name.trim() });
  if (error) throw error;
  return data as Team;
}

export async function joinTeam(inviteCode: string): Promise<Team> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('join_team', {
    p_invite_code: inviteCode.trim().toUpperCase(),
  });
  if (error) {
    if (error.message.includes('invite_rate_limited')) {
      throw new Error('Too many failed invite attempts. Try again in an hour.');
    }
    if (error.message.includes('invalid_invite_code')) {
      throw new Error(
        'That invite code was not found. Check the code from your teammate (or invite link) and try again.',
      );
    }
    if (error.message.includes('already_member') || error.message.includes('already a member')) {
      throw new Error('You are already on that team. Open it under Your teams.');
    }
    if (error.message.includes('not authenticated') || error.message.includes('JWT')) {
      throw new Error('Sign in first, then join with the invite code.');
    }
    throw new Error(error.message || 'Could not join team. Try again.');
  }
  return data as Team;
}

export async function leaveTeam(teamId: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.rpc('leave_team', { p_team_id: teamId });
  if (error) {
    if (error.message.includes('owner_must_transfer_first')) {
      throw new Error('Transfer ownership before leaving, or remove other members first.');
    }
    throw error;
  }
}

export async function removeMember(teamId: string, userId: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.rpc('remove_member', {
    p_team_id: teamId,
    p_user_id: userId,
  });
  if (error) throw mapTeamError(error.message);
}

export async function setMemberRole(teamId: string, userId: string, role: TeamRole): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.rpc('set_member_role', {
    p_team_id: teamId,
    p_user_id: userId,
    p_role: role,
  });
  if (error) throw mapTeamError(error.message);
}

export async function setTeamAsset(teamId: string, userId: string | null): Promise<Team> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('set_team_asset', {
    p_team_id: teamId,
    p_user_id: userId,
  });
  if (error) throw mapTeamError(error.message);
  return data as Team;
}

export async function regenerateInviteCode(teamId: string): Promise<string> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('regenerate_invite_code', { p_team_id: teamId });
  if (error) throw mapTeamError(error.message);
  return data as string;
}

function mapTeamError(message: string): Error {
  if (message.includes('forbidden') || message.includes('owner_only')) {
    return new Error('You do not have permission for that action.');
  }
  if (message.includes('cannot_remove_owner')) {
    return new Error('Cannot remove the team owner.');
  }
  if (message.includes('admin_cannot_remove_admin')) {
    return new Error('Admins cannot remove other admins.');
  }
  if (message.includes('asset_not_member')) {
    return new Error('The team asset must be a current member of this team.');
  }
  if (message.includes('not_a_member')) {
    return new Error('You are not a member of that team.');
  }
  return new Error(message);
}
