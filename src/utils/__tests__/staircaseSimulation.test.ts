import { adaptiveVectorFor, hardTargetFor, stepIntensity, DEFAULT_INTENSITY } from '../adaptiveDifficulty';
import { ufovEngine, ufovThresholdMs } from '../engines/ufov';
import { getProgression } from '../engines/progressions';
import { getProgressedExerciseTypes } from '../engines/progressions';
import { getLevel } from '../engines/levelSpec';

/**
 * Does the difficulty machinery actually measure what it claims to?
 *
 * Every other test here checks a piece in isolation. This one runs a simulated
 * observer with a *known* ability through the real engine and the real
 * staircase, and asks whether the number that comes out corresponds to that
 * ability. It is the only check that could have caught what it did catch: the
 * staircase was inverted on several levels, so doing well made the exercise
 * easier, and the weakest observer was handed the shortest exposure.
 */

/** A player with a fixed perceptual threshold, answering probabilistically. */
function observer(trueThresholdMs: number, seed: number) {
  let rng = seed;
  const rand = () => ((rng = (rng * 1103515245 + 12345) % 2147483648) / 2147483648);
  return (exposureMs: number, hasPeripheral: boolean) => {
    // Chance level: two vehicles, times eight directions when a peripheral
    // target must also be placed. You can be right having seen nothing.
    const guess = hasPeripheral ? 1 / 16 : 1 / 2;
    const p =
      guess +
      (1 - guess) / (1 + Math.exp(-3 * (Math.log(exposureMs) - Math.log(trueThresholdMs))));
    return rand() < p;
  };
}

function runSessions(trueThresholdMs: number, level: number, sessions: number, seed = 7) {
  const progression = getProgression('ufov')!;
  const answer = observer(trueThresholdMs, seed);
  let intensity = DEFAULT_INTENSITY;
  let trials = 0;
  const out: { thresholdMs: number | null; accuracy: number; medianShown: number }[] = [];

  for (let s = 0; s < sessions; s++) {
    const qs: { isCorrect: boolean; exposureMs: number }[] = [];
    for (let i = 0; i < 12; i++) {
      const vector = adaptiveVectorFor({ progression, level, intensity })!;
      const q = ufovEngine.generateOne('medium', vector);
      const exposureMs = q.payload!.exposureMs as number;
      const isCorrect = answer(exposureMs, q.payload!.peripheral != null);
      qs.push({ isCorrect, exposureMs });
      intensity = stepIntensity(intensity, isCorrect, trials);
      trials += 1;
    }
    const shown = qs.map((q) => q.exposureMs).sort((a, b) => a - b);
    out.push({
      thresholdMs: ufovThresholdMs(qs),
      accuracy: qs.filter((q) => q.isCorrect).length / qs.length,
      medianShown: shown[Math.floor(shown.length / 2)],
    });
  }
  return out;
}

describe('the staircase always moves toward harder', () => {
  it('never makes a level easier as the player succeeds', () => {
    // The bug: levels deliberately relax a knob when introducing a new
    // mechanic, and blending toward the next level handed over the relaxation
    // without the mechanic that paid for it. On Wide Vision levels 2 and 4 the
    // exposure got *longer* as the player did better.
    getProgressedExerciseTypes().forEach((type) => {
      const progression = getProgression(type)!;
      progression.levels.forEach((spec) => {
        const easy = adaptiveVectorFor({ progression, level: spec.level, intensity: 0 })!;
        const hard = adaptiveVectorFor({ progression, level: spec.level, intensity: 1 })!;
        const wrongWay: string[] = [];
        if ((hard.studyMs ?? 0) > (easy.studyMs ?? 0)) wrongWay.push('studyMs');
        if ((hard.parTimeMs ?? 0) > (easy.parTimeMs ?? 0)) wrongWay.push('parTimeMs');
        if ((hard.itemCount ?? 0) < (easy.itemCount ?? 0)) wrongWay.push('itemCount');
        if ((hard.distractorCount ?? 0) < (easy.distractorCount ?? 0)) wrongWay.push('distractorCount');
        expect({ type, level: spec.level, wrongWay }).toEqual({ type, level: spec.level, wrongWay: [] });
      });
    });
  });

  it('looks past a level that relaxes a knob to one that tightens it', () => {
    // Wide Vision level 4 runs 300ms down toward level 6's 240ms, rather than
    // up toward level 5's eased 380ms.
    const progression = getProgression('ufov')!;
    expect(getLevel(progression, 5)!.vector.studyMs).toBeGreaterThan(
      getLevel(progression, 4)!.vector.studyMs!,
    );
    expect(hardTargetFor(progression, 4, 'studyMs')).toBe(240);
  });

  it('leaves a knob alone when nothing above is harder on it', () => {
    const progression = getProgression('ufov')!;
    expect(hardTargetFor(progression, 7, 'studyMs')).toBeUndefined();
  });
});

describe('the instrument tracks the observer', () => {
  it('gives a sharper observer a shorter exposure', () => {
    // The measure has to move with ability, or it is measuring nothing. Before
    // the fix this ran backwards.
    const sharp = runSessions(120, 6, 20).slice(-10);
    const dull = runSessions(400, 6, 20).slice(-10);
    const median = (rows: typeof sharp) =>
      rows.reduce((sum, r) => sum + r.medianShown, 0) / rows.length;
    expect(median(sharp)).toBeLessThan(median(dull));
  });

  it('holds a well-matched observer near the 85% target', () => {
    // An observer whose ability sits inside the level's range should be held
    // near the accuracy where learning is fastest.
    const rows = runSessions(120, 6, 20).slice(-10);
    const accuracy = rows.reduce((sum, r) => sum + r.accuracy, 0) / rows.length;
    expect(accuracy).toBeGreaterThan(0.7);
    expect(accuracy).toBeLessThan(0.98);
  });

  it('reports no threshold for an observer who is only guessing', () => {
    // A player far outside the level's range fails most trials. Crediting them
    // with the shortest flash they happened to guess would be a fiction.
    const rows = runSessions(900, 6, 12).slice(-6);
    expect(rows.every((r) => r.thresholdMs === null)).toBe(true);
  });
});
