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
import { useAuthStore } from './authStore';
import { useProgressStore } from './progressStore';
import { logSessionToCloud } from '../services/sync';

// ─── Analytics schema (the data-science dataset) ──────────────────────────────

export interface QuestionLog {
  index: number;
  prompt: string;
  correctAnswer: string;
  userAnswer: string | null;
  isCorrect: boolean;
  responseTimeMs: number;
  parTimeMs: number;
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
      parTimeMs: q.parTimeMs,
      difficulty: q.difficulty,
      pointsEarned: q.pointsEarned,
    })),
  };
}

/** For sessions that don't go through the game screen (baseline, puzzle). */
export interface ManualSessionInput {
  source: ExerciseSource;
  exerciseType: ExerciseType;
  domain: CognitiveDomain;
  interaction: InteractionKind;
  startDifficulty: Difficulty;
  startedAtMs: number;
  questions: QuestionLog[];
}

function manualToSessionLog(input: ManualSessionInput): SessionLog {
  const now = new Date();
  const { date, hourOfDay, dayOfWeek } = localParts(now);
  const correctCount = input.questions.filter((q) => q.isCorrect).length;
  const rts = input.questions.map((q) => q.responseTimeMs).filter((n) => n > 0);
  return {
    id: `${input.startedAtMs}-${Math.floor(Math.random() * 100000)}`,
    startedAt: new Date(input.startedAtMs).toISOString(),
    completedAt: now.toISOString(),
    date,
    hourOfDay,
    dayOfWeek,
    source: input.source,
    exerciseType: input.exerciseType,
    domain: input.domain,
    interaction: input.interaction,
    startDifficulty: input.startDifficulty,
    accuracy: input.questions.length ? correctCount / input.questions.length : 0,
    totalScore: input.questions.reduce((s, q) => s + q.pointsEarned, 0),
    xpEarned: 0,
    avgResponseTimeMs: rts.length ? Math.round(rts.reduce((a, b) => a + b, 0) / rts.length) : 0,
    totalDurationMs: now.getTime() - input.startedAtMs,
    questionCount: input.questions.length,
    correctCount,
    questions: input.questions,
  };
}

/**
 * Best-effort upload of a finished session to the cloud event log — only for a
 * signed-in user who has opted in to research. Fire-and-forget: offline writes
 * are queued by Firestore, and the local log is always the on-device source of
 * truth, so a failure here is harmless.
 */
function maybeUploadSession(log: SessionLog) {
  const uid = useAuthStore.getState().user?.id;
  const consent = useProgressStore.getState().researchConsent;
  if (uid && consent) {
    logSessionToCloud(uid, log).catch(() => {});
  }
}

interface EventLogState {
  sessions: SessionLog[];
  logSession: (result: SessionResult, source: ExerciseSource, startedAtMs: number) => void;
  logManualSession: (input: ManualSessionInput) => void;
  clear: () => void;
  reset: () => void;
}

export const useEventLogStore = create<EventLogState>()(
  persist(
    (set) => ({
      sessions: [],
      logSession: (result, source, startedAtMs) => {
        const log = buildSessionLog(result, source, startedAtMs);
        set((state) => ({ sessions: [...state.sessions, log].slice(-CAP) }));
        maybeUploadSession(log);
      },
      logManualSession: (input) => {
        const log = manualToSessionLog(input);
        set((state) => ({ sessions: [...state.sessions, log].slice(-CAP) }));
        maybeUploadSession(log);
      },
      clear: () => set({ sessions: [] }),
      reset: () => set({ sessions: [] }),
    }),
    {
      name: 'event-log-store',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
