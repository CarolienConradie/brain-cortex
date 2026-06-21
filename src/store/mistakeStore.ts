import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ExerciseType, Difficulty } from '../types';

export interface MistakeEntry {
  exerciseType: ExerciseType;
  difficulty: Difficulty;
  prompt: string;
  displayText: string;
  correctAnswer: string;
  userAnswer: string;
  consecutiveCorrect: number;
  lastSeen: string;
}

const GRADUATE_THRESHOLD = 3;
const MAX_ENTRIES = 200;

interface MistakeState {
  mistakes: MistakeEntry[];
  recordMistake: (entry: Omit<MistakeEntry, 'consecutiveCorrect' | 'lastSeen'>) => void;
  recordCorrectReview: (exerciseType: ExerciseType, prompt: string) => void;
  getMistakesForType: (exerciseType: ExerciseType, difficulty: Difficulty, count: number) => MistakeEntry[];
  clearAll: () => void;
}

export const useMistakeStore = create<MistakeState>()(
  persist(
    (set, get) => ({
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

      getMistakesForType: (exerciseType, difficulty, count) => {
        const all = get().mistakes.filter(
          (m) => m.exerciseType === exerciseType && m.difficulty === difficulty
        );
        const shuffled = [...all].sort(() => Math.random() - 0.5);
        return shuffled.slice(0, count);
      },

      clearAll: () => set({ mistakes: [] }),
    }),
    {
      name: 'mistake-store',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
