import fs from 'fs';
import path from 'path';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { clearPlayerData, whenPlayerDataLoaded } from '../playerData';
import { useProgressStore } from '../progressStore';
import { useFactMasteryStore } from '../factMasteryStore';
import { useCalibrationStore } from '../calibrationStore';
import { useMistakeStore } from '../mistakeStore';
import { useWorkoutStore } from '../workoutStore';
import { useEventLogStore } from '../eventLogStore';
import { outcomeFor, recordOutcome } from '../../utils/engines/recentItems';

jest.mock('../../services/sync', () => ({ logSessionToCloud: jest.fn(async () => {}) }));

describe('clearPlayerData', () => {
  it('leaves nothing of the last player on the device', async () => {
    await whenPlayerDataLoaded();
    useProgressStore.setState({ xp: 900, streak: 4 });
    useFactMasteryStore.getState().recordAttempt('7x8', true, 900);
    useCalibrationStore.getState().record('pattern', 2, { intensity: 0.4, questionsAnswered: 7 });
    useMistakeStore.getState().recordMistake({
      exerciseType: 'analogies', difficulty: 'medium', prompt: 'p', displayText: 'd',
      correctAnswer: 'a', userAnswer: 'b',
    });
    useWorkoutStore.setState({ workouts: { '2026-06-10': { date: '2026-06-10', exercises: [], generatedAt: '' } } });
    useEventLogStore.getState().logManualSession({
      source: 'puzzle', exerciseType: 'pattern', domain: 'reasoning', interaction: 'multiple-choice',
      startDifficulty: 'hard', startedAtMs: 0, questions: [],
    });
    recordOutcome('spelling:easy', 'necessary', false);

    clearPlayerData();

    expect(useProgressStore.getState()).toMatchObject({ xp: 0, streak: 0 });
    expect(useFactMasteryStore.getState().stats).toEqual({});
    expect(useCalibrationStore.getState().byLevel).toEqual({});
    expect(useMistakeStore.getState().mistakes).toEqual([]);
    expect(useWorkoutStore.getState().workouts).toEqual({});
    expect(useEventLogStore.getState().sessions).toEqual([]);
    // The one every list had missed: the next account was drilled on the last
    // player's missed words.
    expect(outcomeFor('spelling:easy', 'necessary')).toBeUndefined();
    expect(JSON.parse((await AsyncStorage.getItem('brain-cortex:recent-items:v1'))!))
      .toEqual({ history: {}, outcomes: {} });
  });

  it('knows about every store that is saved to the device', () => {
    // Adding one? Say here whose it is, and if it's the player's, add it to
    // PLAYER_STORES in store/playerData.ts so signing out clears it.
    const PLAYERS = [
      'calibration-store', 'event-log-store', 'fact-mastery-store',
      'mistake-store', 'progress-store', 'workout-store',
    ];
    const DEVICES = ['settings-store'];
    const dir = path.resolve(__dirname, '..');
    const saved = fs.readdirSync(dir)
      .filter((f) => f.endsWith('.ts'))
      .flatMap((f) => {
        const src = fs.readFileSync(path.join(dir, f), 'utf8');
        return /\bpersist\(/.test(src) ? [src.match(/name: '([\w-]+)'/)![1]] : [];
      });
    expect(saved.sort()).toEqual([...PLAYERS, ...DEVICES].sort());
  });
});
