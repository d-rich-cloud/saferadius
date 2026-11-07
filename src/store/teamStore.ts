import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

type TeamState = {
  activeTeamId: string | null;
  setActiveTeamId: (id: string | null) => void;
};

export const useTeamStore = create<TeamState>()(
  persist(
    (set) => ({
      activeTeamId: null,
      setActiveTeamId: (id) => set({ activeTeamId: id }),
    }),
    {
      name: 'saferadius.activeTeam',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
