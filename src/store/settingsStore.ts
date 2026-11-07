import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type AppearanceMode = 'system' | 'light' | 'dark' | 'night';

export type SettingsState = {
  appearance: AppearanceMode;
  keepAwake: boolean;
  showServiceMarkers: boolean;
  setAppearance: (mode: AppearanceMode) => void;
  setKeepAwake: (value: boolean) => void;
  setShowServiceMarkers: (value: boolean) => void;
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      appearance: 'system',
      keepAwake: false,
      showServiceMarkers: true,
      setAppearance: (appearance) => set({ appearance }),
      setKeepAwake: (keepAwake) => set({ keepAwake }),
      setShowServiceMarkers: (showServiceMarkers) => set({ showServiceMarkers }),
    }),
    {
      name: 'saferadius.settings.v1',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
