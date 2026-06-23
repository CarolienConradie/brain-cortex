import { findRustySkills } from '../rustySkills';
import type { ExerciseLevelState } from '../../store/progressMigration';
import type { ExerciseType } from '../../types';

describe('findRustySkills', () => {
  const today = '2026-06-23';

  it('returns nothing when all skills were played recently', () => {
    const history = [
      { exerciseType: 'multiplication' as ExerciseType, date: '2026-06-22' },
    ];
    const levels: Partial<Record<ExerciseType, ExerciseLevelState>> = {
      multiplication: { highestUnlocked: 3, currentLevel: 3 },
    };
    expect(findRustySkills(history, levels, today)).toEqual([]);
  });

  it('returns a skill not played for 5+ days with highestUnlocked > 1', () => {
    const history = [
      { exerciseType: 'multiplication' as ExerciseType, date: '2026-06-10' },
    ];
    const levels: Partial<Record<ExerciseType, ExerciseLevelState>> = {
      multiplication: { highestUnlocked: 3, currentLevel: 3 },
    };
    const rusty = findRustySkills(history, levels, today);
    expect(rusty).toHaveLength(1);
    expect(rusty[0].exerciseType).toBe('multiplication');
    expect(rusty[0].daysSinceLastPlay).toBe(13);
  });

  it('ignores skills still at level 1 (not invested enough to decay)', () => {
    const history = [
      { exerciseType: 'multiplication' as ExerciseType, date: '2026-06-01' },
    ];
    const levels: Partial<Record<ExerciseType, ExerciseLevelState>> = {
      multiplication: { highestUnlocked: 1, currentLevel: 1 },
    };
    expect(findRustySkills(history, levels, today)).toEqual([]);
  });

  it('limits results to the specified count, sorted by stalest first', () => {
    const history = [
      { exerciseType: 'multiplication' as ExerciseType, date: '2026-06-01' },
      { exerciseType: 'pattern' as ExerciseType, date: '2026-06-05' },
      { exerciseType: 'stroop' as ExerciseType, date: '2026-06-10' },
      { exerciseType: 'spelling' as ExerciseType, date: '2026-06-15' },
    ];
    const levels: Partial<Record<ExerciseType, ExerciseLevelState>> = {
      multiplication: { highestUnlocked: 2, currentLevel: 2 },
      pattern: { highestUnlocked: 2, currentLevel: 2 },
      stroop: { highestUnlocked: 2, currentLevel: 2 },
      spelling: { highestUnlocked: 2, currentLevel: 2 },
    };
    const rusty = findRustySkills(history, levels, today, 2);
    expect(rusty).toHaveLength(2);
    expect(rusty[0].exerciseType).toBe('multiplication');
    expect(rusty[1].exerciseType).toBe('pattern');
  });
});
