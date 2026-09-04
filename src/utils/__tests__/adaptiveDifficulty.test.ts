import {
  DEFAULT_INTENSITY,
  TARGET_ACCURACY,
  adaptiveVectorFor,
  blendVectors,
  describeChallenge,
  replayIntensity,
  stepIntensity,
} from '../adaptiveDifficulty';
import { memoryProgression } from '../engines/levels/memory.levels';

describe('the 85% staircase', () => {
  it('moves up on a correct answer and down on a miss', () => {
    expect(stepIntensity(0.5, true)).toBeGreaterThan(0.5);
    expect(stepIntensity(0.5, false)).toBeLessThan(0.5);
  });

  it('drops far faster than it climbs — that ratio is what sets the target', () => {
    // Kaernbach weighted up-down: step ratio = p / (1 - p). At 85% that's 5.67.
    const up = stepIntensity(0.5, true) - 0.5;
    const down = 0.5 - stepIntensity(0.5, false);
    expect(down / up).toBeCloseTo(TARGET_ACCURACY / (1 - TARGET_ACCURACY), 5);
  });

  it('takes bigger steps early, so a new player reaches their band fast', () => {
    const early = stepIntensity(0.2, true, 0) - 0.2;
    const settled = stepIntensity(0.2, true, 100) - 0.2;
    expect(early).toBeGreaterThan(settled * 2);
  });

  it('keeps the 85% target while step sizes shrink', () => {
    // Scaling both directions equally must not move the convergence point.
    // Pivot at 0.75 so even the largest warm-up step lands inside the level —
    // clamping at a rail would distort the ratio and make this vacuous.
    [0, 20, 100].forEach((trials) => {
      const up = stepIntensity(0.75, true, trials) - 0.75;
      const down = 0.75 - stepIntensity(0.75, false, trials);
      expect(down / up).toBeCloseTo(TARGET_ACCURACY / (1 - TARGET_ACCURACY), 5);
    });
  });

  it('starts a brand-new level gently — first contact should be winnable', () => {
    expect(DEFAULT_INTENSITY).toBeLessThan(0.25);
  });

  it('stays inside the level it belongs to', () => {
    expect(replayIntensity(0.9, Array(50).fill(true))).toBe(1);
    expect(replayIntensity(0.1, Array(50).fill(false))).toBe(0);
  });

  it('settles near the middle when the player is answering at ~85%', () => {
    // Simulate a player whose true accuracy tracks the difficulty: the harder
    // it gets, the more they miss. The staircase should find equilibrium
    // rather than running to either rail.
    let intensity = DEFAULT_INTENSITY;
    let hits = 0;
    const TRIALS = 4_000;
    // Accuracy falls linearly from 100% at intensity 0 to 60% at intensity 1.
    const accuracyAt = (i: number) => 1 - 0.4 * i;
    let rng = 12345;
    const rand = () => ((rng = (rng * 1103515245 + 12345) % 2147483648) / 2147483648);

    for (let t = 0; t < TRIALS; t++) {
      const correct = rand() < accuracyAt(intensity);
      if (t > TRIALS / 2) hits += correct ? 1 : 0;
      intensity = stepIntensity(intensity, correct);
    }
    const settledAccuracy = hits / (TRIALS / 2);
    // Converges on the target, not on "always right" or "always wrong".
    expect(settledAccuracy).toBeGreaterThan(0.78);
    expect(settledAccuracy).toBeLessThan(0.92);
    expect(intensity).toBeGreaterThan(0);
    expect(intensity).toBeLessThan(1);
  });
});

describe('vector blending', () => {
  const base = { itemCount: 4, distractorCount: 2, studyMs: 4_000, parTimeMs: 20_000, custom: { pool: 'fruits' } };
  // Per-knob "intensity 1" values — each in the direction that is *harder*,
  // which is not always the next level's value. See hardTargetFor.
  const next = { itemCount: 6, distractorCount: 4, studyMs: 5_000, parTimeMs: 24_000 };

  it('returns the base vector untouched at intensity 0', () => {
    expect(blendVectors(base, next, 0)).toMatchObject({
      itemCount: 4, distractorCount: 2, studyMs: 4_000, parTimeMs: 20_000,
    });
  });

  it('reaches the next level\'s load at intensity 1', () => {
    expect(blendVectors(base, next, 1)).toMatchObject({
      itemCount: 6, distractorCount: 4, studyMs: 5_000, parTimeMs: 24_000,
    });
  });

  it('interpolates in between, rounding item counts to whole items', () => {
    const mid = blendVectors(base, next, 0.5);
    expect(mid.itemCount).toBe(5);
    expect(mid.distractorCount).toBe(3);
    expect(mid.studyMs).toBe(4_500);
  });

  it('never interpolates mechanics — the rules must not change mid-session', () => {
    // Blending `custom` would flip backward recall or swap the symbol pool
    // partway through, which reads as the app breaking rather than adapting.
    [0, 0.25, 0.5, 0.75, 1].forEach((t) => {
      expect(blendVectors(base, next, t).custom).toEqual({ pool: 'fruits' });
    });
  });

  it('holds a knob still when nothing above is harder on it', () => {
    // At the top of a ladder, or where every level above relaxes this knob,
    // there is no harder value to move toward — so it must not move.
    const held = blendVectors(base, {}, 0.7);
    expect(held).toMatchObject({
      itemCount: 4, distractorCount: 2, studyMs: 4_000, parTimeMs: 20_000,
    });
  });
});

describe('adaptiveVectorFor', () => {
  it('scales a real level toward the one above it', () => {
    const easy = adaptiveVectorFor({ progression: memoryProgression, level: 5, intensity: 0 });
    const hard = adaptiveVectorFor({ progression: memoryProgression, level: 5, intensity: 1 });
    expect(easy!.itemCount).toBe(5 - 1); // L5 is 4 items
    expect(hard!.itemCount).toBe(5);     // L6 is 5
    // Colour coding is a mechanic, so it survives the whole range.
    expect(hard!.custom?.colorCoded).toBe(true);
  });

  it('leaves legacy sessions alone', () => {
    expect(adaptiveVectorFor({ progression: undefined, level: 3, intensity: 0.5 })).toBeUndefined();
    expect(adaptiveVectorFor({ progression: memoryProgression, level: undefined, intensity: 0.5 })).toBeUndefined();
  });
});

describe('describeChallenge', () => {
  it('treats a clean sweep on a new level as a good start, not a fault', () => {
    // Starting easy is correct. A first encounter with a level should be
    // winnable, and getting everything right builds the habit.
    const early = describeChallenge(1, { sessionsAtLevel: 0 });
    expect(early.band).toBe('settling-in');
    expect(early.label).toBe('Clean sweep');
  });

  it('celebrates a perfect run at the top of the ladder', () => {
    // Once something is genuinely learned, fluent 100% recall IS the goal.
    const mastered = describeChallenge(1, { sessionsAtLevel: 20, atTopOfLadder: true });
    expect(mastered.band).toBe('mastered');
    expect(mastered.label).toBe('Perfect recall');
  });

  it('only calls it outgrown once the player has been here a while', () => {
    const settled = describeChallenge(0.98, { sessionsAtLevel: 8 });
    expect(settled.band).toBe('too-easy');
    // Framed as a promotion, never as a telling-off.
    expect(settled.detail).toMatch(/next level/);
  });

  it('recognises the sweet spot around the target', () => {
    expect(describeChallenge(0.85, { sessionsAtLevel: 5 }).band).toBe('sweet-spot');
    expect(describeChallenge(0.7, { sessionsAtLevel: 5 }).band).toBe('sweet-spot');
  });

  it('flags a session that was out of reach', () => {
    expect(describeChallenge(0.4, { sessionsAtLevel: 5 }).band).toBe('too-hard');
  });
});
