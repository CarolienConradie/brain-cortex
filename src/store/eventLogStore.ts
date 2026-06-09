import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  CognitiveDomain,
  Difficulty,
  ExerciseSource,
  ExerciseType,
  InteractionKind,
  SessionResult,
} from '../types';
import { getEngine } from '../utils/engines';

// ─── Analytics schema (the data-science dataset) ──────────────────────────────

export interface QuestionLog {
  index: number;
  prompt: string;
  correctAnswer: string;
  userAnswer: string | null;
  isCorrect: boolean;
  responseTimeMs: number;
  timeLimitMs: number;
  difficulty: Difficulty;
  pointsEarned: number;
}

export interface SessionLog {
  id: string;
  startedAt: string;        // ISO
  completedAt: string;      // ISO
  date: string;             // YYYY-MM-DD (local)
  hourOfDay: number;        // 0–23 local
  dayOfWeek: number;        // 0 (Sun) – 6 (Sat)
  source: ExerciseSource;
  exerciseType: ExerciseType;
  domain: CognitiveDomain;
  interaction: InteractionKind;
  startDifficulty: Difficulty;
  accuracy: number;         // 0–1
  totalScore: number;
  xpEarned: number;
  avgResponseTimeMs: number;
  totalDurationMs: number;
  questionCount: number;
  correctCount: number;
  questions: QuestionLog[];
}

const CAP = 5000; // plenty for a personal study; export regularly to keep everything

function localParts(d: Date) {
  return {
    date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
    hourOfDay: d.getHours(),
    dayOfWeek: d.getDay(),
  };
}

/** Build a rich, flat-friendly log entry from a finished session. */
export function buildSessionLog(
  result: SessionResult,
  source: ExerciseSource,
  startedAtMs: number
): SessionLog {
  const meta = getEngine(result.exerciseType).meta;
  const { date, hourOfDay, dayOfWeek } = localParts(new Date(result.completedAt));
  return {
    id: `${startedAtMs}-${Math.floor(Math.random() * 100000)}`,
    startedAt: new Date(startedAtMs).toISOString(),
    completedAt: result.completedAt,
    date,
    hourOfDay,
    dayOfWeek,
    source,
    exerciseType: result.exerciseType,
    domain: meta.domain,
    interaction: meta.interaction,
    startDifficulty: result.difficulty,
    accuracy: result.accuracy,
    totalScore: result.totalScore,
    xpEarned: result.xpEarned,
    avgResponseTimeMs: result.avgResponseTimeMs,
    totalDurationMs: result.totalDurationMs,
    questionCount: result.questions.length,
    correctCount: result.questions.filter((q) => q.isCorrect).length,
    questions: result.questions.map((q, i) => ({
      index: i,
      prompt: q.question.prompt ?? q.question.displayText,
      correctAnswer: q.correctAnswerLabel,
      userAnswer: q.userAnswerLabel,
      isCorrect: q.isCorrect,
      responseTimeMs: q.responseTimeMs,
      timeLimitMs: q.timeLimitMs,
      difficulty: q.difficulty,
      pointsEarned: q.pointsEarned,
    })),
  };
}

interface EventLogState {
  sessions: SessionLog[];
  logSession: (result: SessionResult, source: ExerciseSource, startedAtMs: number) => void;
  clear: () => void;
  reset: () => void;
}

export const useEventLogStore = create<EventLogState>()(
  persist(
    (set) => ({
      sessions: [],
      logSession: (result, source, startedAtMs) =>
        set((state) => ({
          sessions: [...state.sessions, buildSessionLog(result, source, startedAtMs)].slice(-CAP),
        })),
      clear: () => set({ sessions: [] }),
      reset: () => set({ sessions: [] }),
    }),
    {
      name: 'event-log-store',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
