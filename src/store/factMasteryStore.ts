import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  FactKey,
  FactStats,
  applyAttempt,
  mergeFactStats,
  setFactStatsProvider,
} from '../utils/factMastery';

/**
 * Per-fact mastery for the times tables, persisted across sessions.
 *
 * The scoring model itself lives in utils/factMastery (pure, unit-tested);
 * this store is just the persisted record plus the write path from the game
 * screen.
 */

interface FactMasteryState {
  stats: FactStats;
  recordAttempt: (key: FactKey, correct: boolean, responseMs: number) => void;
  /** Merge a cloud record in, keeping the better-evidenced entry per fact. */
  hydrateFromCloud: (stats: FactStats) => void;
  clearAll: () => void;
}

export const useFactMasteryStore = create<FactMasteryState>()(
  persist(
    (set) => ({
      stats: {},

      recordAttempt: (key, correct, responseMs) => {
        set((state) => ({
          stats: {
            ...state.stats,
            [key]: applyAttempt(state.stats[key], correct, responseMs),
          },
        }));
      },

      hydrateFromCloud: (stats) => {
        set((state) => ({ stats: mergeFactStats(state.stats, stats) }));
      },

      clearAll: () => set({ stats: {} }),
    }),
    {
      name: 'fact-mastery-store',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);

/**
 * Point the engines' stats provider at this store. Called once at startup —
 * engines stay free of store (and AsyncStorage) imports so they remain
 * testable in plain Node.
 */
export function initFactMastery(): void {
  setFactStatsProvider(() => useFactMasteryStore.getState().stats);
}
