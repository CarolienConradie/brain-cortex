import { daysAgoStr, toYMD, todayStr, yesterdayStr } from '../dates';

describe('date helpers', () => {
  it('returns a YYYY-MM-DD string for today', () => {
    expect(todayStr()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('returns a YYYY-MM-DD string for yesterday', () => {
    expect(yesterdayStr()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('yesterday sorts before today', () => {
    expect(yesterdayStr() < todayStr()).toBe(true);
  });

  it('yesterday is exactly one day before today', () => {
    const today = new Date(`${todayStr()}T12:00:00`);
    const yesterday = new Date(`${yesterdayStr()}T12:00:00`);
    const diffHours = (today.getTime() - yesterday.getTime()) / (1000 * 60 * 60);
    // Not exactly 24: the two days either side of a clock change differ by one.
    expect(Math.abs(diffHours - 24)).toBeLessThanOrEqual(1);
  });

  it('names the local day right up to both sides of midnight', () => {
    // The UTC day would be wrong for one of these in every zone but UTC.
    expect(toYMD(new Date(2026, 5, 10, 0, 1))).toBe('2026-06-10');
    expect(toYMD(new Date(2026, 5, 10, 23, 59))).toBe('2026-06-10');
  });

  it('counts back across month and year ends', () => {
    expect(daysAgoStr(1, new Date(2026, 2, 1, 9))).toBe('2026-02-28');
    expect(daysAgoStr(3, new Date(2026, 0, 2, 9))).toBe('2025-12-30');
  });
});

describe('there is one place that formats a day', () => {
  it('no other source file rolls its own YYYY-MM-DD', () => {
    // Eight copies had grown up, and one of them quietly used the UTC day.
    const fs = require('fs') as typeof import('fs');
    const path = require('path') as typeof import('path');
    const root = path.resolve(__dirname, '../..');
    const offenders: string[] = [];
    const walk = (dir: string) => {
      fs.readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
        const file = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name !== '__tests__') walk(file);
        } else if (/\.tsx?$/.test(entry.name) && file !== path.join(root, 'utils/dates.ts')) {
          const src = fs.readFileSync(file, 'utf8');
          if (/getMonth\(\) \+ 1\)\.padStart|toISOString\(\)\.(slice\(0, 10\)|split\('T'\))/.test(src)) {
            offenders.push(path.relative(root, file));
          }
        }
      });
    };
    walk(root);
    expect(offenders).toEqual([]);
  });
});
