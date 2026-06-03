import React from 'react';
import { DOMAIN_META, DOMAIN_ORDER } from '../../src/constants/domains';

export function DomainTable() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16 }}>
      {DOMAIN_ORDER.map((d) => {
        const meta = DOMAIN_META[d];
        return (
          <div
            key={d}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: '10px 14px',
              borderRadius: 12,
              border: '1px solid rgba(0,0,0,0.08)',
            }}
          >
            <span
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: meta.color + '22',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 20,
              }}
            >
              {meta.icon}
            </span>
            <div>
              <div style={{ fontWeight: 700, color: meta.color }}>{meta.label}</div>
              <div style={{ fontSize: 13, opacity: 0.7 }}>{meta.blurb}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
