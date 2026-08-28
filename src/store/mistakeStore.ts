import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ExerciseType, Difficulty } from '../types';

/**
 * A question the player got wrong, kept so it can be reviewed.
 *
 * This store is the *record* of what went wrong. It deliberately does not
 * schedule anything: biasing a live session toward missed items is handled
 * where the questions are actually generated — Leitner boxes for bank-backed
 * exercises (see engines/recentItems) and per-fact weighting for the times
 * tables (see factMastery). A read method here for in-session replay sat
 * unused for the app's whole life and was removed rather than left looking
 * like a feature.
 */
export interface MistakeEntry {
  exerciseType: ExerciseType;
  difficulty: Difficulty;
  prompt: string;
  displayText: string;
  correctAnswer: string;
  userAnswer: string;
  consecutiveCorrect: number;
  lastSeen: string;
  /**
   * Which bank item this question drew, when it came from one. Lets a review
   * done here feed the same spaced schedule the exercise itself uses, so
   * working through your mistakes actually changes what you get asked next.
   * Absent for generated exercises, which have no fixed item to schedule.
   */
  reviewBucket?: string;
  reviewKey?: string;
}

const GRADUATE_THRESHOLD = 3;
const MAX_ENTRIES = 200;

interface MistakeState {
  mistakes: MistakeEntry[];
  recordMistake: (entry: Omit<MistakeEntry, 'consecutiveCorrect' | 'lastSeen'>) => void;
  recordCorrectReview: (exerciseType: ExerciseType, prompt: string) => void;
  /** Merge a cloud record in, keeping the more-recent entry per question. */
  hydrateFromCloud: (entries: MistakeEntry[]) => void;
  clearAll: () => void;
}

export const useMistakeStore = create<MistakeState>()(
  persist(
    (set) => ({
      mistakes: [],

      recordMistake: (entry) => {
        set((state) => {
          const key = `${entry.exerciseType}::${entry.prompt}`;
          const existing = state.mistakes.findIndex(
            (m) => `${m.exerciseType}::${m.prompt}` === key
          );

          const updated = [...state.mistakes];
          const newEntry: MistakeEntry = {
            ...entry,
            consecutiveCorrect: 0,
            lastSeen: new Date().toISOString(),
          };

          if (existing >= 0) {
            updated[existing] = { ...newEntry, consecutiveCorrect: 0 };
          } else {
            updated.push(newEntry);
            if (updated.length > MAX_ENTRIES) updated.shift();
          }

          return { mistakes: updated };
        });
      },

      recordCorrectReview: (exerciseType, prompt) => {
        set((state) => {
          const updated = state.mistakes.map((m) => {
            if (m.exerciseType === exerciseType && m.prompt === prompt) {
              const next = m.consecutiveCorrect + 1;
              if (next >= GRADUATE_THRESHOLD) return null;
              return { ...m, consecutiveCorrect: next, lastSeen: new Date().toISOString() };
            }
            return m;
          }).filter(Boolean) as MistakeEntry[];
          return { mistakes: updated };
        });
      },

      hydrateFromCloud: (entries) => {
        set((state) => {
          const byKey = new Map<string, MistakeEntry>();
          // Local first, then let a fresher cloud entry win. Whole-document
          // last-write-wins would drop a session's worth of corrections made
          // on another device.
          [...state.mistakes, ...entries].forEach((m) => {
            const key = `${m.exerciseType}::${m.prompt}`;
            const existing = byKey.get(key);
            if (!existing || m.lastSeen > existing.lastSeen) byKey.set(key, m);
          });
          return { mistakes: [...byKey.values()].slice(-MAX_ENTRIES) };
        });
      },

      clearAll: () => set({ mistakes: [] }),
    }),
    {
      name: 'mistake-store',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
