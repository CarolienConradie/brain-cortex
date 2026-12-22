import {
  buildDemoSnapshot,
  buildDemoFactStats,
  buildDemoCalibration,
  buildDemoMistakes,
} from '../demoData';
import { allFacts, masterySummary } from '../factMastery';
import { getAvailableEngines, isExerciseAvailable } from '../engines';
import { getProgression } from '../engines/progressions';
import { getLevel } from '../engines/levelSpec';
import { calibrationRows } from '../calibrationSummary';
import { buildWeeklySummary } from '../weeklyReport';
import { getLevelFromXP } from '../../constants/levels';
import { daysAgoStr, todayStr } from '../dates';

describe('demo snapshot', () => {
  const snapshot = buildDemoSnapshot();

  it('only showcases exercises the player can actually open', () => {
    // It used to seed `multiplication` and `addition`, both since retired,
    // so the demo was demonstrating exercises that no longer appear anywhere.
    Object.keys(snapshot.exerciseLevels).forEach((type) => {
      expect({ type, playable: isExerciseAvailable(type as never) })
        .toEqual({ type, playable: true });
    });
    snapshot.sessionHistory.forEach((s) => {
      expect({ type: s.exerciseType, playable: isExerciseAvailable(s.exerciseType) })
        .toEqual({ type: s.exerciseType, playable: true });
    });
  });

  it('puts every seeded level inside its own ladder', () => {
    Object.entries(snapshot.exerciseLevels).forEach(([type, state]) => {
      const progression = getProgression(type as never)!;
      expect({ type, exists: getLevel(progression, state!.currentLevel) != null })
        .toEqual({ type, exists: true });
    });
  });

  it('adds up, so no two screens disagree', () => {
    const { sessionHistory: history, domains } = snapshot;
    expect(snapshot.level).toBe(getLevelFromXP(snapshot.xp));
    Object.entries(domains).forEach(([domain, stat]) => {
      expect({ domain, sessions: stat.sessions })
        .toEqual({ domain, sessions: history.filter((s) => s.domain === domain).length });
    });
    // The streak is as long as the unbroken run of days ending yesterday.
    const days = new Set(history.map((s) => s.date));
    let run = 0;
    while (days.has(daysAgoStr(run + 1))) run++;
    expect(snapshot.streak).toBe(run);
  });

  it('files each seeded session under the domain its exercise trains', () => {
    const domainOf = new Map(getAvailableEngines().map((e) => [e.meta.type, e.meta.domain]));
    snapshot.sessionHistory.forEach((s) => {
      expect({ type: s.exerciseType, domain: s.domain })
        .toEqual({ type: s.exerciseType, domain: domainOf.get(s.exerciseType) });
    });
  });
});

describe('demo fact mastery', () => {
  const stats = buildDemoFactStats();

  it('looks like someone genuinely partway through the grid', () => {
    const counts = masterySummary(allFacts(), stats);
    // Every band should be represented, or the grid screen demos badly.
    expect(counts.mastered).toBeGreaterThan(0);
    expect(counts.shaky).toBeGreaterThan(0);
    expect(counts.unseen).toBeGreaterThan(0);
    expect(counts.mastered).toBeLessThan(allFacts().length);
  });

  it('has the anchors cold and the hard corner shaky', () => {
    // The shape should read as plausible learning, not random noise.
    const counts = masterySummary(allFacts(), stats);
    expect(counts.mastered).toBeGreaterThan(counts.shaky);
  });

  it('only references real facts', () => {
    const valid = new Set(allFacts());
    Object.keys(stats).forEach((k) => expect(valid.has(k)).toBe(true));
  });

  it('is deterministic, so the demo looks the same every time', () => {
    expect(JSON.stringify(buildDemoFactStats())).toBe(JSON.stringify(stats));
  });
});

describe('demo calibration', () => {
  it('produces rows for the levels the demo is actually sitting on', () => {
    const rows = calibrationRows({
      byLevel: buildDemoCalibration(),
      exerciseLevels: buildDemoSnapshot().exerciseLevels,
    });
    // A calibration keyed to a level the demo isn't on would silently show
    // nothing, which is exactly the bug this guards.
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.map((r) => r.exerciseType)).toContain('times-tables');
  });

  it('shows both a settled reading and a provisional one', () => {
    const rows = calibrationRows({
      byLevel: buildDemoCalibration(),
      exerciseLevels: buildDemoSnapshot().exerciseLevels,
    });
    expect(rows.some((r) => r.provisional)).toBe(true);
    expect(rows.some((r) => !r.provisional)).toBe(true);
  });
});

describe('demo weekly comparison', () => {
  it('has a previous week to compare against', () => {
    // Without one, "Week in review" falls back to "first week" everywhere and
    // the comparison, the whole point of the card, never shows.
    const summary = buildWeeklySummary({
      history: buildDemoSnapshot().sessionHistory,
      today: todayStr(),
    });
    expect(summary.sessionsThisWeek).toBeGreaterThan(0);
    expect(summary.sessionsLastWeek).toBeGreaterThan(0);
  });

  it('shows a domain that actually improved', () => {
    const summary = buildWeeklySummary({
      history: buildDemoSnapshot().sessionHistory,
      today: todayStr(),
    });
    expect(summary.mostImprovedDomain).not.toBeNull();
    expect(summary.mostImprovedDelta).toBeGreaterThan(0);
  });

  it('reports minutes from real durations, not the fallback', () => {
    // Every seeded session carries a duration, so nothing here should be
    // relying on the 90-second assumption.
    expect(buildDemoSnapshot().sessionHistory.every((r) => r.totalDurationMs != null)).toBe(true);
  });
});

describe('demo streak shields', () => {
  it('lands on the state where a rest day is available', () => {
    // A feature demoed only in its disabled state is a feature nobody finds.
    const snapshot = buildDemoSnapshot();
    expect(snapshot.recoveryShields).toBeGreaterThan(0);
    // lastActiveDate must be before today, or the button is correctly inert.
    expect(snapshot.lastActiveDate).not.toBe(todayStr());
  });
});

describe('demo mistakes', () => {
  it('gives the review screen something to work through', () => {
    const mistakes = buildDemoMistakes();
    expect(mistakes.length).toBeGreaterThan(0);
    mistakes.forEach((m) => {
      expect(isExerciseAvailable(m.exerciseType)).toBe(true);
      expect(m.correctAnswer).not.toBe(m.userAnswer);
    });
  });
});
