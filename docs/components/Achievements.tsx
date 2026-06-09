import React from 'react';
import { ACHIEVEMENTS, ACHIEVEMENT_ORDER, RARITY_COLORS } from '../../src/constants/achievements';

export function AchievementGrid() {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 12, marginTop: 16 }}>
      {ACHIEVEMENT_ORDER.map((id) => {
        const a = ACHIEVEMENTS[id];
        const c = RARITY_COLORS[a.rarity];
        return (
          <div key={id} style={{ background: c.bg, border: `1.5px solid ${c.border}`, borderRadius: 12, padding: 12 }}>
            <div style={{ fontSize: 24 }}>{a.icon}</div>
            <div style={{ fontWeight: 700, color: c.text, marginTop: 4 }}>{a.title}</div>
            <div style={{ fontSize: 13, opacity: 0.7 }}>{a.description}</div>
            <div style={{ fontSize: 10, fontWeight: 700, color: c.text, marginTop: 6, textTransform: 'uppercase', letterSpacing: 0.5 }}>
              {a.rarity}
            </div>
          </div>
        );
      })}
    </div>
  );
}
