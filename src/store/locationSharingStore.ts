import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { SharingDuration } from '@/features/locationSharing/throttle';

type LocationSharingState = {
  sharing: boolean;
  teamId: string | null;
  duration: SharingDuration;
  sharingUntil: string | null;
  setSharing: (value: {
    sharing: boolean;
    teamId: string | null;
    duration?: SharingDuration;
    sharingUntil?: string | null;
  }) => void;
  stop: () => void;
};

export const useLocationSharingStore = create<LocationSharingState>()(
  persist(
    (set) => ({
      sharing: false,
      teamId: null,
      duration: 'until_off',
      sharingUntil: null,
      setSharing: ({ sharing, teamId, duration, sharingUntil }) =>
        set({
          sharing,
          teamId,
          duration: duration ?? 'until_off',
          sharingUntil: sharingUntil ?? null,
        }),
      stop: () => set({ sharing: false, teamId: null, sharingUntil: null }),
    }),
    {
      name: 'saferadius.locationSharing.v1',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
