import { migrateProgressStore } from '../../store/progressMigration';

describe('migrateProgressStore — null / empty input', () => {
  it('returns null untouched', () => {
    expect(migrateProgressStore(null, 1)).toBeNull();
  });

  it('passes through an unrecognised future version', () => {
    const blob = { exerciseLevels: { multiplication: { highestUnlocked: 3, currentLevel: 3 } } };
    expect(migrateProgressStore(blob, 99)).toBe(blob);
  });
});

describe('migrateProgressStore — v0 → v2', () => {
  it('folds legacy multiplication state into the speed domain and seeds exerciseLevels', () => {
    const v0 = {
      brainScore: 72,
      totalExercisesCompleted: 5,
      bestAccuracy: 0.9,
      lastActiveDate: '2026-05-30',
      adaptiveDifficulty: 'medium',
      sessionHistory: [
        // pre-v1 records have neither exerciseType nor domain
        { accuracy: 0.8, avgResponseTimeMs: 2000 },
      ],
    };
    const out = migrateProgressStore(v0, 0);

    // v0 → v1: domain populated, sessions tagged with multiplication/speed
    expect(out.domains.speed.adaptiveDifficulty).toBe('medium');
    expect(out.sessionHistory[0].exerciseType).toBe('multiplication');
    expect(out.sessionHistory[0].domain).toBe('speed');
    expect(out).not.toHaveProperty('adaptiveDifficulty');

    // v1 → v2: multiplication gets a level state seeded from medium → 3
    expect(out.exerciseLevels.multiplication).toEqual({
      highestUnlocked: 3,
      currentLevel: 3,
    });
  });
});

describe('migrateProgressStore — v1 → v2', () => {
  it('seeds exerciseLevels from each session-history exercise type', () => {
    const v1 = {
      domains: {
        speed: { score: 60, sessions: 5, bestAccuracy: 0.9, lastPlayed: '2026-05-30', adaptiveDifficulty: 'hard' },
        memory: { score: 50, sessions: 2, bestAccuracy: 0.7, lastPlayed: '2026-05-29', adaptiveDifficulty: 'easy' },
        attention: { score: 50, sessions: 0, bestAccuracy: 0, lastPlayed: null, adaptiveDifficulty: 'beginner' },
        reasoning: { score: 50, sessions: 0, bestAccuracy: 0, lastPlayed: null, adaptiveDifficulty: 'beginner' },
        language: { score: 50, sessions: 0, bestAccuracy: 0, lastPlayed: null, adaptiveDifficulty: 'beginner' },
      },
      sessionHistory: [
        { exerciseType: 'multiplication', domain: 'speed' },
        { exerciseType: 'memory-sequence', domain: 'memory' },
      ],
    };

    const out = migrateProgressStore(v1, 1);

    expect(out.exerciseLevels.multiplication).toEqual({ highestUnlocked: 4, currentLevel: 4 }); // hard → 4
    expect(out.exerciseLevels['memory-sequence']).toEqual({ highestUnlocked: 2, currentLevel: 2 }); // easy → 2
    // Domains stay untouched.
    expect(out.domains).toBe(v1.domains);
  });

  it('initialises exerciseLevels to {} when sessionHistory is missing', () => {
    const v1 = { domains: {} };
    const out = migrateProgressStore(v1, 1);
    expect(out.exerciseLevels).toEqual({});
  });

  it('skips unknown exercise types instead of throwing', () => {
    const v1 = {
      domains: {},
      sessionHistory: [
        { exerciseType: 'totally-not-a-real-type' as any, domain: 'speed' },
        { exerciseType: 'multiplication', domain: 'speed' },
      ],
    };
    const out = migrateProgressStore(v1, 1);
    expect(out.exerciseLevels.multiplication).toBeDefined();
    expect(out.exerciseLevels['totally-not-a-real-type']).toBeUndefined();
  });

  it('falls back to level 1 when the domain stat is missing', () => {
    const v1 = {
      sessionHistory: [{ exerciseType: 'multiplication', domain: 'speed' }],
      // no `domains` field at all
    };
    const out = migrateProgressStore(v1, 1);
    expect(out.exerciseLevels.multiplication).toEqual({ highestUnlocked: 1, currentLevel: 1 });
  });

  it('is idempotent at v2 (already-migrated blobs pass through)', () => {
    const v2 = {
      exerciseLevels: { multiplication: { highestUnlocked: 3, currentLevel: 2 } },
      sessionHistory: [],
      domains: {},
    };
    expect(migrateProgressStore(v2, 2)).toBe(v2);
  });
});
