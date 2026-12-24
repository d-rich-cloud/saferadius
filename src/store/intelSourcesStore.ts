import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type IntelSourceId =
  | 'dataminr'
  | 'citizen'
  | 'crimeometer'
  | 'spotcrime'
  | 'socrata-chicago'
  | 'socrata-nyc'
  | 'socrata-la'
  | 'boston-open-data'
  | 'mock'
  | 'team';

type IntelSourcesState = {
  enabled: Record<IntelSourceId, boolean>;
  configured: Partial<Record<IntelSourceId, boolean>>;
  lastSuccessAt: Partial<Record<IntelSourceId, string>>;
  setEnabled: (id: IntelSourceId, value: boolean) => void;
  setConfigured: (map: Partial<Record<IntelSourceId, boolean>>) => void;
  markSuccess: (id: IntelSourceId, at?: string) => void;
  isEnabled: (id: IntelSourceId) => boolean;
};

const DEFAULT_ENABLED: Record<IntelSourceId, boolean> = {
  dataminr: true,
  citizen: false,
  crimeometer: false,
  spotcrime: false,
  'socrata-chicago': true,
  'socrata-nyc': true,
  'socrata-la': true,
  'boston-open-data': true,
  mock: true,
  team: true,
};

export const useIntelSourcesStore = create<IntelSourcesState>()(
  persist(
    (set, get) => ({
      enabled: { ...DEFAULT_ENABLED },
      configured: {},
      lastSuccessAt: {},
      setEnabled: (id, value) =>
        set((state) => ({
          enabled: { ...state.enabled, [id]: value },
        })),
      setConfigured: (map) =>
        set((state) => ({
          configured: { ...state.configured, ...map },
        })),
      markSuccess: (id, at) =>
        set((state) => ({
          lastSuccessAt: {
            ...state.lastSuccessAt,
            [id]: at ?? new Date().toISOString(),
          },
        })),
      isEnabled: (id) => get().enabled[id] !== false,
    }),
    {
      name: 'saferadius.intelSources',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        enabled: state.enabled,
        lastSuccessAt: state.lastSuccessAt,
      }),
    },
  ),
);
