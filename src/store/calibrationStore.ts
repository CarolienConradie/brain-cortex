import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ExerciseType } from '../types';
import { DEFAULT_INTENSITY } from '../utils/adaptiveDifficulty';

/**
 * Where each player sits inside each level — their personal difficulty
 * calibration, persisted so it carries between sessions.
 *
 * Without persistence the 85% staircase would restart from a guess every time
 * the app opens, and the first few questions of every session would be
 * mis-pitched. With it, the app remembers that *this* person finds level 5
 * comfortable at 0.8 and pitches them there from question one.
 */

const key = (type: ExerciseType, level: number) => `${type}:${level}`;

/** What we know about one player at one level. */
export interface LevelCalibration {
  /** Position within the level, 0–1. */
  intensity: number;
  /** Questions answered at this level. Drives staircase step size. */
  trials: number;
  /** Sessions played at this level. Drives the results-screen framing. */
  sessions: number;
}

const FRESH: LevelCalibration = { intensity: DEFAULT_INTENSITY, trials: 0, sessions: 0 };

interface CalibrationState {
  /** Calibration keyed by `${exerciseType}:${level}`. */
  byLevel: Record<string, LevelCalibration>;
  get: (type: ExerciseType, level: number) => LevelCalibration;
  record: (
    type: ExerciseType,
    level: number,
    update: { intensity: number; questionsAnswered: number },
  ) => void;
  hydrateFromCloud: (byLevel: Record<string, LevelCalibration>) => void;
  clearAll: () => void;
}

export const useCalibrationStore = create<CalibrationState>()(
  persist(
    (set, get) => ({
      byLevel: {},

      get: (type, level) => get().byLevel[key(type, level)] ?? FRESH,

      record: (type, level, update) => {
        set((state) => {
          const k = key(type, level);
          const prev = state.byLevel[k] ?? FRESH;
          return {
            byLevel: {
              ...state.byLevel,
              [k]: {
                intensity: update.intensity,
                trials: prev.trials + update.questionsAnswered,
                sessions: prev.sessions + 1,
              },
            },
          };
        });
      },

      hydrateFromCloud: (byLevel) => {
        // Keep whichever side has seen more trials at each level — that's the
        // better-calibrated estimate of where this player sits.
        set((state) => {
          const merged = { ...state.byLevel };
          Object.entries(byLevel).forEach(([k, cal]) => {
            const mine = merged[k];
            if (!mine || cal.trials > mine.trials) merged[k] = cal;
          });
          return { byLevel: merged };
        });
      },

      clearAll: () => set({ byLevel: {} }),
    }),
    {
      name: 'calibration-store',
      version: 2,
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
