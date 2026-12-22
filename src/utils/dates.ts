/**
 * Calendar days as local-time YYYY-MM-DD strings, the format every stored date
 * in the app uses.
 *
 * Always local, never `toISOString().slice(0, 10)`: that is the UTC day, which
 * for anyone away from Greenwich is the wrong one for part of every day, and
 * the classic source of "I lost my streak overnight" bug reports.
 */

export function toYMD(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** The day `n` days before `from`. Calendar arithmetic, so DST can't skew it. */
export function daysAgoStr(n: number, from: Date = new Date()): string {
  return toYMD(new Date(from.getFullYear(), from.getMonth(), from.getDate() - n));
}

export function todayStr(): string {
  return daysAgoStr(0);
}

export function yesterdayStr(): string {
  return daysAgoStr(1);
}
