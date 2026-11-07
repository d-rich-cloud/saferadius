import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type AppearanceMode = 'system' | 'light' | 'dark' | 'night';

export type SettingsState = {
  appearance: AppearanceMode;
  keepAwake: boolean;
  showServiceMarkers: boolean;
  /** Dev/preview only: inject ~300 markers for map FPS checks. */
  stress300Markers: boolean;
  setAppearance: (mode: AppearanceMode) => void;
  setKeepAwake: (value: boolean) => void;
  setShowServiceMarkers: (value: boolean) => void;
  setStress300Markers: (value: boolean) => void;
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      appearance: 'system',
      keepAwake: false,
      showServiceMarkers: true,
      stress300Markers: false,
      setAppearance: (appearance) => set({ appearance }),
      setKeepAwake: (keepAwake) => set({ keepAwake }),
      setShowServiceMarkers: (showServiceMarkers) => set({ showServiceMarkers }),
      setStress300Markers: (stress300Markers) => set({ stress300Markers }),
    }),
    {
      name: 'saferadius.settings.v1',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
