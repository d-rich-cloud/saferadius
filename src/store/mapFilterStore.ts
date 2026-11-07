import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { ThreatCategory, ThreatSeverity, ThreatSourceKind } from '@/types/threat';

export type ThreatSortMode = 'recency' | 'distance';
export type TimeWindowHours = 1 | 6 | 24 | 168 | 720;

export type MapFilterState = {
  sortMode: ThreatSortMode;
  kinds: ThreatSourceKind[];
  categories: ThreatCategory[];
  timeWindowHours: TimeWindowHours | null;
  minSeverity: ThreatSeverity;
  setSortMode: (mode: ThreatSortMode) => void;
  setKinds: (kinds: ThreatSourceKind[]) => void;
  toggleKind: (kind: ThreatSourceKind) => void;
  setCategories: (categories: ThreatCategory[]) => void;
  toggleCategory: (category: ThreatCategory) => void;
  setTimeWindowHours: (hours: TimeWindowHours | null) => void;
  setMinSeverity: (severity: ThreatSeverity) => void;
};

const ALL_KINDS: ThreatSourceKind[] = ['official', 'realtime_intel', 'team'];
const ALL_CATEGORIES: ThreatCategory[] = ['violent', 'property', 'disorder', 'other'];

export const useMapFilterStore = create<MapFilterState>()(
  persist(
    (set, get) => ({
      sortMode: 'recency',
      kinds: [...ALL_KINDS],
      categories: [...ALL_CATEGORIES],
      timeWindowHours: null,
      minSeverity: 1,
      setSortMode: (sortMode) => set({ sortMode }),
      setKinds: (kinds) => set({ kinds }),
      toggleKind: (kind) => {
        const current = get().kinds;
        const next = current.includes(kind)
          ? current.filter((k) => k !== kind)
          : [...current, kind];
        set({ kinds: next.length ? next : [...ALL_KINDS] });
      },
      setCategories: (categories) => set({ categories }),
      toggleCategory: (category) => {
        const current = get().categories;
        const next = current.includes(category)
          ? current.filter((c) => c !== category)
          : [...current, category];
        set({ categories: next.length ? next : [...ALL_CATEGORIES] });
      },
      setTimeWindowHours: (timeWindowHours) => set({ timeWindowHours }),
      setMinSeverity: (minSeverity) => set({ minSeverity }),
    }),
    {
      name: 'saferadius.mapFilters.v1',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);

export const TIME_WINDOW_OPTIONS: { hours: TimeWindowHours; label: string }[] = [
  { hours: 1, label: '1h' },
  { hours: 6, label: '6h' },
  { hours: 24, label: '24h' },
  { hours: 168, label: '7d' },
  { hours: 720, label: '30d' },
];
