import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { useAuthStore } from '@/features/auth/authStore';
import { fetchMyTeams, fetchTeamMembers } from '@/features/teams/api';
import { nextRealtimeTopic } from '@/lib/realtimeTopic';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';
import { useTeamStore } from '@/store/teamStore';

export function useTeamsBootstrap() {
  const user = useAuthStore((s) => s.user);
  const setTeams = useTeamStore((s) => s.setTeams);
  const setMembers = useTeamStore((s) => s.setMembers);
  const activeTeamId = useTeamStore((s) => s.activeTeamId);
  const handleRemovedFromTeam = useTeamStore((s) => s.handleRemovedFromTeam);
  const queryClient = useQueryClient();

  const teamsQuery = useQuery({
    queryKey: ['my-teams', user?.id],
    enabled: Boolean(user) && isSupabaseConfigured(),
    queryFn: fetchMyTeams,
  });

  useEffect(() => {
    if (teamsQuery.data) setTeams(teamsQuery.data);
  }, [teamsQuery.data, setTeams]);

  const membersQuery = useQuery({
    queryKey: ['team-members', activeTeamId],
    enabled: Boolean(activeTeamId) && Boolean(user),
    queryFn: () => fetchTeamMembers(activeTeamId!),
  });

  useEffect(() => {
    if (membersQuery.data) setMembers(membersQuery.data);
  }, [membersQuery.data, setMembers]);

  useEffect(() => {
    if (!user || !isSupabaseConfigured()) return;
    const supabase = getSupabase();
    const channel = supabase
      .channel(nextRealtimeTopic(`membership:${user.id}`))
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'team_members',
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          const teamId = (payload.old as { team_id?: string }).team_id;
          if (teamId) {
            handleRemovedFromTeam(teamId);
            void queryClient.invalidateQueries({ queryKey: ['my-teams'] });
            void queryClient.removeQueries({ queryKey: ['team-messages', teamId] });
            void queryClient.removeQueries({ queryKey: ['team-locations', teamId] });
          }
        },
      )
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'teams' }, (payload) => {
        const next = payload.new as { id?: string; asset_user_id?: string | null };
        if (!next.id) return;
        const current = useTeamStore.getState().teams;
        if (!current.some((team) => team.id === next.id)) return;
        useTeamStore
          .getState()
          .setTeams(
            current.map((team) =>
              team.id === next.id ? { ...team, asset_user_id: next.asset_user_id ?? null } : team,
            ),
          );
        void queryClient.invalidateQueries({ queryKey: ['my-teams', user.id] });
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [user, handleRemovedFromTeam, queryClient]);

  return {
    teams: teamsQuery.data ?? [],
    members: membersQuery.data ?? [],
    isLoading: teamsQuery.isLoading,
    refetch: () => {
      void teamsQuery.refetch();
      void membersQuery.refetch();
    },
  };
}
