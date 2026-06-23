import React from 'react';
import { LEVEL_THRESHOLDS } from '../../src/constants/levels';
import { humanizeMechanic, LevelProgression } from '../../src/utils/engines/levelSpec';
import { multiplicationProgression } from '../../src/utils/engines/levels/multiplication.levels';
import { memoryProgression } from '../../src/utils/engines/levels/memory.levels';
import { spellingProgression } from '../../src/utils/engines/levels/spelling.levels';
import { patternProgression } from '../../src/utils/engines/levels/pattern.levels';
import { stroopProgression } from '../../src/utils/engines/levels/stroop.levels';
import { oddOneOutProgression } from '../../src/utils/engines/levels/oddOneOut.levels';
import { equationFixProgression } from '../../src/utils/engines/levels/equationFix.levels';
import { analogiesProgression } from '../../src/utils/engines/levels/analogies.levels';

/**
 * The cumulative XP → user-level curve. Different concept from the
 * per-exercise level ladders below — this one tracks overall account
 * progress, not mastery of any one exercise.
 */
export function XpLadder() {
  const max = LEVEL_THRESHOLDS[LEVEL_THRESHOLDS.length - 1] || 1;
  return (
    <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 6 }}>
      {LEVEL_THRESHOLDS.map((xp, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <code style={{ width: 56, fontSize: 12 }}>Lv {i + 1}</code>
          <div style={{ flex: 1, height: 14, background: '#EEF0F4', borderRadius: 7, overflow: 'hidden' }}>
            <div style={{ width: `${Math.max(2, (xp / max) * 100)}%`, height: '100%', background: '#6C63FF', borderRadius: 7 }} />
          </div>
          <code style={{ width: 72, textAlign: 'right', fontSize: 12 }}>{xp.toLocaleString()} XP</code>
        </div>
      ))}
    </div>
  );
}

// Keep the old name as a re-export so older mdx pages don't break.
export const LevelLadder = XpLadder;

/**
 * Render a single per-exercise progression — each level row shows the
 * label, mechanic chips, and the unlock criteria. Imported from the same
 * `.levels.ts` files the app ships, so the docs stay in sync automatically.
 */
function ProgressionLadder({ progression }: { progression: LevelProgression }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
      {progression.levels.map((spec) => (
        <div
          key={spec.level}
          style={{
            display: 'flex',
            gap: 12,
            alignItems: 'flex-start',
            padding: 10,
            borderRadius: 8,
            background: spec.isBoss ? '#FFF4E0' : '#F7F7FA',
            border: `1px solid ${spec.isBoss ? '#D69E2E' : '#E4E6EB'}`,
          }}
        >
          <div
            style={{
              width: 28,
              height: 28,
              borderRadius: 14,
              background: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
              flexShrink: 0,
            }}
          >
            {spec.level}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700 }}>
              {spec.label}
              {spec.isBoss ? ' 👑' : ''}
            </div>
            {spec.mechanics.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                {spec.mechanics.map((m) => (
                  <span
                    key={m}
                    style={{
                      fontSize: 11,
                      padding: '2px 8px',
                      borderRadius: 999,
                      background: m === 'boss' ? '#D69E2E' : '#fff',
                      color: m === 'boss' ? '#fff' : '#555',
                      border: `1px solid ${m === 'boss' ? '#D69E2E' : '#E4E6EB'}`,
                    }}
                  >
                    {humanizeMechanic(m)}
                  </span>
                ))}
              </div>
            )}
            <UnlockSummary unlock={spec.unlock} isLast={spec.level === progression.levels.length} />
          </div>
        </div>
      ))}
    </div>
  );
}

function UnlockSummary({
  unlock,
  isLast,
}: {
  unlock: LevelProgression['levels'][number]['unlock'];
  isLast: boolean;
}) {
  if (isLast) return null;
  const parts: string[] = [];
  if (unlock.minSessions != null)         parts.push(`${unlock.minSessions} sessions`);
  if (unlock.minAccuracy != null)         parts.push(`${Math.round(unlock.minAccuracy * 100)}% accuracy`);
  if (unlock.minStreak != null)           parts.push(`streak ${unlock.minStreak}`);
  if (unlock.noHintCompletions != null)   parts.push(`${unlock.noHintCompletions} no-hint`);
  if (unlock.bossWinsRequired != null)    parts.push(`${unlock.bossWinsRequired} boss wins`);
  if (unlock.minSpeedRatio != null)       parts.push(`speed ≥ ${Math.round(unlock.minSpeedRatio * 100)}%`);
  if (parts.length === 0) return null;
  return (
    <div style={{ fontSize: 11, color: '#777', marginTop: 6 }}>
      Unlock next: {parts.join(' · ')}
    </div>
  );
}

/** Multiplication's hand-authored 6-level progression. */
export function MultiplicationLadder() {
  return <ProgressionLadder progression={multiplicationProgression} />;
}

/** Memory's 7-level progression — distractors → backward recall → abstraction → boss. */
export function MemoryLadder() {
  return <ProgressionLadder progression={memoryProgression} />;
}

/** Spelling's 6-level progression — the hint mechanic peels away across the ladder. */
export function SpellingLadder() {
  return <ProgressionLadder progression={spellingProgression} />;
}

/** Pattern Finder's 6-level progression — rule count and abstraction ramp. */
export function PatternLadder() {
  return <ProgressionLadder progression={patternProgression} />;
}

/** Stroop's 6-level progression — mode flip and time pressure. */
export function StroopLadder() {
  return <ProgressionLadder progression={stroopProgression} />;
}

/** Odd One Out's progression — distractor count and abstraction. */
export function OddOneOutLadder() {
  return <ProgressionLadder progression={oddOneOutProgression} />;
}

/** Equation Fix's progression — operator complexity ramps. */
export function EquationFixLadder() {
  return <ProgressionLadder progression={equationFixProgression} />;
}

/** Analogies progression — abstraction and distractor difficulty. */
export function AnalogiesLadder() {
  return <ProgressionLadder progression={analogiesProgression} />;
}
