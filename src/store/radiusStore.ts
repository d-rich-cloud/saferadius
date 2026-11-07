import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import {
  DEFAULT_RADIUS_ID,
  getRadiusMeters,
  isRadiusOptionId,
  type RadiusOptionId,
} from '@/utils/radius';

type RadiusState = {
  radiusId: RadiusOptionId;
  setRadiusId: (id: RadiusOptionId) => void;
  radiusMeters: number;
};

export const useRadiusStore = create<RadiusState>()(
  persist(
    (set) => ({
      radiusId: DEFAULT_RADIUS_ID,
      radiusMeters: getRadiusMeters(DEFAULT_RADIUS_ID),
      setRadiusId: (id) =>
        set({
          radiusId: id,
          radiusMeters: getRadiusMeters(id),
        }),
    }),
    {
      name: 'saferadius.radius',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ radiusId: state.radiusId }),
      merge: (persisted, current) => {
        const persistedId =
          persisted &&
          typeof persisted === 'object' &&
          'radiusId' in persisted &&
          typeof (persisted as { radiusId: unknown }).radiusId === 'string' &&
          isRadiusOptionId((persisted as { radiusId: string }).radiusId)
            ? (persisted as { radiusId: RadiusOptionId }).radiusId
            : current.radiusId;

        return {
          ...current,
          radiusId: persistedId,
          radiusMeters: getRadiusMeters(persistedId),
        };
      },
    },
  ),
);
