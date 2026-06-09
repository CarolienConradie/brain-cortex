import React from 'react';
import { LEVEL_THRESHOLDS } from '../../src/constants/levels';

export function LevelLadder() {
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
