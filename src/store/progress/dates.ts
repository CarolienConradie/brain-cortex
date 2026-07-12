// Local-time YYYY-MM-DD helpers. UTC-based helpers would shift the streak
// boundary for anyone west of UTC and are the classic source of "I lost my
// streak overnight" bug reports.

function toYMD(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function todayStr(): string {
  return toYMD(new Date());
}

export function yesterdayStr(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return toYMD(d);
}
