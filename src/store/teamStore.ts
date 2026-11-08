import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { Team, TeamMember, TeamRole } from '@/types/team';

type TeamState = {
  activeTeamId: string | null;
  teams: Team[];
  members: TeamMember[];
  myRole: TeamRole | null;
  removedNotice: string | null;
  setActiveTeamId: (id: string | null) => void;
  setTeams: (teams: Team[]) => void;
  setMembers: (members: TeamMember[]) => void;
  setRemovedNotice: (msg: string | null) => void;
  /** Drop a team the user was removed from; fall back to first remaining. */
  handleRemovedFromTeam: (teamId: string) => void;
};

export const useTeamStore = create<TeamState>()(
  persist(
    (set, get) => ({
      activeTeamId: null,
      teams: [],
      members: [],
      myRole: null,
      removedNotice: null,
      setActiveTeamId: (id) => set({ activeTeamId: id }),
      setTeams: (teams) => {
        const active = get().activeTeamId;
        const stillActive = active && teams.some((t) => t.id === active);
        set({
          teams,
          activeTeamId: stillActive ? active : (teams[0]?.id ?? null),
        });
      },
      setMembers: (members) => {
        set({ members });
      },
      setRemovedNotice: (removedNotice) => set({ removedNotice }),
      handleRemovedFromTeam: (teamId) => {
        const teams = get().teams.filter((t) => t.id !== teamId);
        const activeTeamId =
          get().activeTeamId === teamId ? (teams[0]?.id ?? null) : get().activeTeamId;
        set({
          teams,
          activeTeamId,
          members: get().activeTeamId === teamId ? [] : get().members,
          removedNotice: 'You were removed from a team.',
        });
      },
    }),
    {
      name: 'saferadius.activeTeam',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        activeTeamId: state.activeTeamId,
      }),
    },
  ),
);
