import React from 'react';
// Imported straight from the app — these render the *real* values, always in sync.
import { Colors, Spacing, Radius, FontSize } from '../../src/constants/theme';

export function ColorPalette() {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 14, marginTop: 16 }}>
      {Object.entries(Colors).map(([name, value]) => (
        <div key={name}>
          <div style={{ height: 52, borderRadius: 10, background: String(value), border: '1px solid rgba(0,0,0,0.08)' }} />
          <div style={{ fontSize: 13, fontWeight: 600, marginTop: 6 }}>{name}</div>
          <div style={{ fontSize: 11, opacity: 0.6, fontFamily: 'monospace' }}>{String(value)}</div>
        </div>
      ))}
    </div>
  );
}

export function SpacingScale() {
  return (
    <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
      {Object.entries(Spacing).map(([name, value]) => (
        <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <code style={{ width: 70, fontSize: 12 }}>{name} · {value}</code>
          <div style={{ height: 14, width: Number(value), background: '#6C63FF', borderRadius: 4 }} />
        </div>
      ))}
    </div>
  );
}

export function RadiusScale() {
  return (
    <div style={{ marginTop: 16, display: 'flex', gap: 18, flexWrap: 'wrap' }}>
      {Object.entries(Radius).map(([name, value]) => (
        <div key={name} style={{ textAlign: 'center' }}>
          <div style={{ width: 56, height: 56, background: '#EAE8FF', border: '2px solid #6C63FF', borderRadius: Number(value) }} />
          <div style={{ fontSize: 12, marginTop: 6 }}>{name}</div>
        </div>
      ))}
    </div>
  );
}

export function TypeScale() {
  return (
    <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 6 }}>
      {Object.entries(FontSize).map(([name, value]) => (
        <div key={name} style={{ fontSize: Number(value), lineHeight: 1.3 }}>
          <span style={{ opacity: 0.5, fontSize: 12, fontFamily: 'monospace', marginRight: 10 }}>{name}·{value}</span>
          Brain Cortex
        </div>
      ))}
    </div>
  );
}
