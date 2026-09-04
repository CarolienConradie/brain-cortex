import {
  CENTRE_TARGETS,
  FIXATION_MS,
  MASK_MS,
  SPOKES,
  describeExposure,
  expectedAnswer,
  ufovEngine,
  ufovThresholdMs,
  ufovThresholdSeries,
} from '../engines/ufov';
import { ufovProgression } from '../engines/levels/ufov.levels';
import { validateProgression, DifficultyVector } from '../engines/levelSpec';
import { getProgression } from '../engines/progressions';

const vectorFor = (level: number) =>
  ufovProgression.levels.find((l) => l.level === level)!.vector;

describe('ufov engine', () => {
  it('puts one of the two vehicles at fixation', () => {
    for (let i = 0; i < 30; i++) {
      const q = ufovEngine.generateOne('easy');
      expect(CENTRE_TARGETS).toContain(q.payload?.centre);
    }
  });

  it('shows both vehicles over a run — not always the same one', () => {
    const seen = new Set<unknown>();
    for (let i = 0; i < 60; i++) seen.add(ufovEngine.generateOne('easy').payload?.centre);
    expect(seen.size).toBe(2);
  });

  it('omits the peripheral target on central-only levels', () => {
    // UFOV subtest 1: processing speed at fixation, nothing in the periphery.
    const q = ufovEngine.generateOne('beginner', vectorFor(1));
    expect(q.payload?.peripheral).toBeNull();
    expect(expectedAnswer(q)).toMatch(/^(car|truck)$/);
  });

  it('places the peripheral target on one of eight spokes', () => {
    const v = vectorFor(4);
    const seen = new Set<number>();
    for (let i = 0; i < 200; i++) {
      const spoke = ufovEngine.generateOne('easy', v).payload?.peripheral as number;
      expect(Number.isInteger(spoke)).toBe(true);
      expect(spoke).toBeGreaterThanOrEqual(0);
      expect(spoke).toBeLessThan(SPOKES);
      seen.add(spoke);
    }
    // Every direction gets used — a target that never appears left would train
    // an asymmetric field.
    expect(seen.size).toBe(SPOKES);
  });

  it('requires both halves of the answer when there is a peripheral target', () => {
    const q = ufovEngine.generateOne('easy', vectorFor(4));
    const centre = String(q.payload?.centre);
    const spoke = q.payload?.peripheral as number;

    expect(ufovEngine.isCorrect(q, `${centre},${spoke}`)).toBe(true);
    // Right vehicle, wrong direction.
    expect(ufovEngine.isCorrect(q, `${centre},${(spoke + 1) % SPOKES}`)).toBe(false);
    // Right direction, wrong vehicle.
    const other = centre === 'car' ? 'truck' : 'car';
    expect(ufovEngine.isCorrect(q, `${other},${spoke}`)).toBe(false);
    // Vehicle alone is not an answer to a divided-attention trial.
    expect(ufovEngine.isCorrect(q, centre)).toBe(false);
  });

  it('adds distractors only where the level asks for them', () => {
    expect((ufovEngine.generateOne('easy', vectorFor(4)).payload?.distractors as [])).toHaveLength(0);
    const cluttered = ufovEngine.generateOne('medium', vectorFor(5));
    expect((cluttered.payload?.distractors as []).length).toBeGreaterThan(10);
  });

  it('keeps distractors inside the display', () => {
    const q = ufovEngine.generateOne('medium', vectorFor(6));
    (q.payload?.distractors as Array<{ angle: number; radius: number }>).forEach((d) => {
      expect(d.angle).toBeGreaterThanOrEqual(0);
      expect(d.angle).toBeLessThan(SPOKES);
      expect(d.radius).toBeGreaterThan(0);
      expect(d.radius).toBeLessThanOrEqual(1);
    });
  });

  it('reads exposure from the vector, so the staircase can tune it', () => {
    // studyMs is one of the knobs the in-session staircase interpolates.
    // Exposure IS the difficulty in this task, so this wiring is the point.
    const q = ufovEngine.generateOne('easy', { studyMs: 210 } as DifficultyVector);
    expect(q.payload?.exposureMs).toBe(210);
  });

  it('refuses an exposure too short to actually be displayed', () => {
    // Below a few frames the stimulus may not survive a render pass, and the
    // task would be measuring the renderer rather than the player.
    const q = ufovEngine.generateOne('hard', { studyMs: 5 } as DifficultyVector);
    expect(q.payload?.exposureMs).toBeGreaterThanOrEqual(60);
  });

  it('budgets fixation, flash and mask into the study duration', () => {
    // The mask is what makes exposure duration mean anything — without it the
    // afterimage can be read at leisure.
    const total = ufovEngine.studyDurationMs!('easy', { studyMs: 300 } as DifficultyVector);
    expect(total).toBe(FIXATION_MS + 300 + MASK_MS);
    expect(MASK_MS).toBeGreaterThan(0);
  });

  it('humanises the answer for the results breakdown', () => {
    const q = ufovEngine.generateOne('easy', vectorFor(4));
    const label = ufovEngine.correctAnswerLabel(q);
    expect(label).toMatch(/^(Car|Truck), (up|down|left|right|upper|lower)/);
  });
});

describe('ufov progression', () => {
  it('is a valid progression', () => {
    expect(validateProgression(ufovProgression)).toEqual([]);
  });

  it('is registered', () => {
    expect(getProgression('ufov')).toBe(ufovProgression);
  });

  it('introduces the three UFOV subtests in order', () => {
    const peripheralFrom = ufovProgression.levels.find(
      (l) => l.vector.custom?.peripheral === true,
    )!.level;
    const distractorsFrom = ufovProgression.levels.find(
      (l) => (l.vector.distractorCount ?? 0) > 0,
    )!.level;
    // Central identification, then divided attention, then selective attention.
    expect(peripheralFrom).toBeGreaterThan(1);
    expect(distractorsFrom).toBeGreaterThan(peripheralFrom);
  });

  it('pushes the peripheral target further out as you climb', () => {
    const ecc = ufovProgression.levels
      .filter((l) => typeof l.vector.custom?.eccentricity === 'number')
      .map((l) => l.vector.custom!.eccentricity as number);
    // Widening the useful field is the trained outcome — it has to actually widen.
    expect(ecc[ecc.length - 1]).toBeGreaterThan(ecc[0]);
  });

  it('never asks for an exposure the engine would refuse', () => {
    ufovProgression.levels.forEach((l) => {
      expect({ level: l.level, ms: l.vector.studyMs! }).toEqual({
        level: l.level,
        ms: Math.max(60, l.vector.studyMs!),
      });
    });
  });

  it('eases exposure when a new mechanic arrives', () => {
    // One new thing at a time: the level that introduces peripheral targets,
    // and the one that introduces distractors, both get more time than the
    // level before them.
    const byLevel = new Map(ufovProgression.levels.map((l) => [l.level, l.vector.studyMs!]));
    const introduces = ufovProgression.levels.filter((l, i) => {
      const prev = ufovProgression.levels[i - 1];
      if (!prev) return false;
      const gainedPeripheral =
        l.vector.custom?.peripheral === true && prev.vector.custom?.peripheral !== true;
      const gainedClutter =
        (l.vector.distractorCount ?? 0) > 0 && (prev.vector.distractorCount ?? 0) === 0;
      return gainedPeripheral || gainedClutter;
    });
    expect(introduces.length).toBeGreaterThan(0);
    introduces.forEach((l) => {
      expect({ level: l.level, easier: byLevel.get(l.level)! > byLevel.get(l.level - 1)! }).toEqual({
        level: l.level,
        easier: true,
      });
    });
  });
});

describe('ufovThresholdMs', () => {
  it('reports the exposure the player is operating at', () => {
    // A UFOV result is a threshold, not a score: 80% at 500ms and 80% at 160ms
    // are wildly different performances, and accuracy alone cannot tell them
    // apart. The staircase means one session spans several exposures.
    expect(ufovThresholdMs([
      { isCorrect: true, exposureMs: 500 },
      { isCorrect: true, exposureMs: 220 },
      { isCorrect: true, exposureMs: 380 },
    ])).toBe(380);
  });

  it('is not dragged down by one lucky short flash', () => {
    // It used to take the minimum. The central task is a two-way choice, so
    // you are right half the time having seen nothing — a simulated observer
    // at 28% accuracy was still credited with a 237ms threshold picked up from
    // whichever short flash they guessed.
    const withLuckyGuess = ufovThresholdMs([
      { isCorrect: true, exposureMs: 400 },
      { isCorrect: true, exposureMs: 420 },
      { isCorrect: true, exposureMs: 380 },
      { isCorrect: true, exposureMs: 90 },
    ]);
    expect(withLuckyGuess).toBeGreaterThan(200);
  });

  it('ignores exposures the player did not actually clear', () => {
    // Being shown a 120ms flash proves nothing if you got it wrong.
    expect(ufovThresholdMs([
      { isCorrect: false, exposureMs: 120 },
      { isCorrect: true, exposureMs: 400 },
      { isCorrect: true, exposureMs: 400 },
      { isCorrect: true, exposureMs: 400 },
    ])).toBe(400);
  });

  it('refuses to report a threshold from a session spent guessing', () => {
    // Below about two thirds correct the number would be describing luck, and
    // saying nothing is better than saying something meaningless.
    expect(ufovThresholdMs([
      { isCorrect: true, exposureMs: 200 },
      { isCorrect: false, exposureMs: 200 },
      { isCorrect: false, exposureMs: 200 },
      { isCorrect: false, exposureMs: 200 },
    ])).toBeNull();
  });

  it('returns null rather than inventing a threshold', () => {
    expect(ufovThresholdMs([{ isCorrect: false, exposureMs: 200 }])).toBeNull();
    expect(ufovThresholdMs([])).toBeNull();
  });

  it('ignores questions from exercises that have no exposure', () => {
    // A Marathon session mixes engines; only the UFOV questions carry one.
    expect(ufovThresholdMs([
      { isCorrect: true },
      { isCorrect: true, exposureMs: 300 },
    ])).toBe(300);
  });

  it('gives a plain sense of scale at every level of the ladder', () => {
    ufovProgression.levels.forEach((lv) => {
      const text = describeExposure(lv.vector.studyMs!);
      expect({ level: lv.level, described: text.length > 5 }).toEqual({
        level: lv.level, described: true,
      });
      // No milliseconds or jargon in the human-facing line.
      expect(text).not.toMatch(/\d|ms|frame/i);
    });
  });
});

describe('ufovThresholdSeries', () => {
  const session = (completedAt: string, qs: { isCorrect: boolean; exposureMs?: number }[]) =>
    ({ completedAt, questions: qs });

  it('gives one threshold per session, oldest first', () => {
    const series = ufovThresholdSeries([
      session('2026-08-03T00:00:00Z', [{ isCorrect: true, exposureMs: 300 }]),
      session('2026-08-01T00:00:00Z', [{ isCorrect: true, exposureMs: 500 }]),
      session('2026-08-02T00:00:00Z', [{ isCorrect: true, exposureMs: 400 }]),
    ]);
    expect(series.map((p) => p.thresholdMs)).toEqual([500, 400, 300]);
  });

  it('drops sessions where no threshold was established', () => {
    // A failed session establishes nothing. Plotting it as zero would read as
    // a spectacular result on a chart where lower is better.
    const series = ufovThresholdSeries([
      session('2026-08-01T00:00:00Z', [{ isCorrect: false, exposureMs: 200 }]),
      session('2026-08-02T00:00:00Z', [{ isCorrect: true, exposureMs: 350 }]),
    ]);
    expect(series).toHaveLength(1);
    expect(series[0].thresholdMs).toBe(350);
  });

  it('ignores sessions from other exercises entirely', () => {
    expect(ufovThresholdSeries([
      session('2026-08-01T00:00:00Z', [{ isCorrect: true }, { isCorrect: true }]),
    ])).toEqual([]);
  });

  it('picks the UFOV questions out of a mixed Marathon session', () => {
    // A Marathon rotates engines, so the session type is not a reliable filter.
    const series = ufovThresholdSeries([
      session('2026-08-01T00:00:00Z', [
        { isCorrect: true },                        // mental math, no exposure
        { isCorrect: true, exposureMs: 260 },       // ufov
        { isCorrect: true, exposureMs: 260 },       // ufov
        { isCorrect: false, exposureMs: 180 },      // ufov, missed
      ]),
    ]);
    expect(series).toHaveLength(1);
    expect(series[0].thresholdMs).toBe(260);
  });

  it('handles an empty log', () => {
    expect(ufovThresholdSeries([])).toEqual([]);
  });
});
