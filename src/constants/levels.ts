// Pure level/XP curve — no React Native imports, so it can be shared with the
// docs site (and unit-tested) directly.

/** Cumulative total XP required to reach each level (index 0 = Level 1). */
export const LEVEL_THRESHOLDS: number[] = [
  0, 300, 750, 1400, 2300, 3500, 5000, 7000, 9500, 12500,
  16000, 20000, 25000, 31000, 38000,
];

export function getLevelFromXP(xp: number): number {
  for (let i = LEVEL_THRESHOLDS.length - 1; i >= 0; i--) {
    if (xp >= LEVEL_THRESHOLDS[i]) return i + 1;
  }
  return 1;
}

export function getLevelProgress(xp: number): {
  level: number;
  xpInLevel: number;
  xpNeeded: number;
  progress: number;
  xpForCurrent: number;
  xpForNext: number;
} {
  const level = getLevelFromXP(xp);
  const xpForCurrent = LEVEL_THRESHOLDS[Math.min(level - 1, LEVEL_THRESHOLDS.length - 1)] ?? 0;
  const xpForNext = LEVEL_THRESHOLDS[Math.min(level, LEVEL_THRESHOLDS.length - 1)] ?? LEVEL_THRESHOLDS[LEVEL_THRESHOLDS.length - 1];
  const xpInLevel = xp - xpForCurrent;
  const xpNeeded = xpForNext - xpForCurrent;
  return { level, xpInLevel, xpNeeded, progress: xpNeeded > 0 ? xpInLevel / xpNeeded : 1, xpForCurrent, xpForNext };
}
