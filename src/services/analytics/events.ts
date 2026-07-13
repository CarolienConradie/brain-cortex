import type { CognitiveDomain, Difficulty, ExerciseType } from '../../types';
import type { AchievementId } from '../../constants/achievements';

// Typed event catalogue. One tagged union per event; adding a new event is
// one entry here and every provider gets it for free. Values in payloads are
// deliberately primitives — no PII, no full session objects — so provider
// choice (PostHog, Amplitude, self-host) is free.

export type AnalyticsEvent =
  | { type: 'session_start'; exerciseType: ExerciseType; domain: CognitiveDomain; difficulty: Difficulty; level?: number; isBoss?: boolean; source?: string }
  | { type: 'session_complete'; exerciseType: ExerciseType; domain: CognitiveDomain; difficulty: Difficulty; level?: number; accuracy: number; avgResponseMs: number; totalScore: number; xpEarned: number; durationMs: number }
  | { type: 'session_abandon'; exerciseType: ExerciseType; level?: number; questionIndex: number; reason: 'nav_back' | 'app_backgrounded' | 'error' }
  | { type: 'question_answered'; exerciseType: ExerciseType; level?: number; correct: boolean; responseMs: number; questionIndex: number }
  | { type: 'difficulty_promoted'; from: Difficulty; to: Difficulty; domain: CognitiveDomain }
  | { type: 'difficulty_demoted'; from: Difficulty; to: Difficulty; domain: CognitiveDomain }
  | { type: 'level_unlocked'; exerciseType: ExerciseType; fromLevel: number; toLevel: number }
  | { type: 'streak_extended'; streak: number }
  | { type: 'streak_broken'; previousStreak: number; usedShield: boolean }
  | { type: 'achievement_unlocked'; id: AchievementId }
  | { type: 'daily_reminder_scheduled'; hour: number; minute: number }
  | { type: 'daily_reminder_opened' }
  | { type: 'paywall_view'; source: string }
  | { type: 'purchase'; productId: string; priceCents: number; currency: string };

export type AnalyticsEventType = AnalyticsEvent['type'];
