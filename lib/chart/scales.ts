import { max, min } from "d3-array";

/**
 * Y domain covering the data with headroom, always anchored to zero so
 * bars have a baseline. Supports all-positive, all-negative, and mixed data.
 */
export function paddedDomain(values: number[]): [number, number] {
  const lo = Math.min(0, min(values) ?? 0);
  const hi = Math.max(0, max(values) ?? 0);
  if (lo === 0 && hi === 0) return [0, 10];
  return [lo * 1.15, hi * 1.15];
}

/**
 * Y domain fitted to the data's own range with headroom, for line charts,
 * where forcing a zero baseline would flatten series like 980–1000.
 */
export function fittedDomain(
  values: number[],
  /** Version 2: headroom doesn't take the axis across zero (def.ts) */
  stopAtZero = true
): [number, number] {
  const lo = min(values);
  const hi = max(values);
  if (lo === undefined || hi === undefined) return [0, 10];
  const pad = lo === hi ? Math.abs(lo) * 0.1 || 1 : (hi - lo) * 0.1;
  if (!stopAtZero) return [lo - pad, hi + pad];
  // Headroom never takes the axis across zero when the data doesn't cross it
  return [
    lo >= 0 && hi > 0 ? Math.max(0, lo - pad) : lo - pad,
    hi <= 0 && lo < 0 ? Math.min(0, hi + pad) : hi + pad,
  ];
}

/**
 * A domain d3 can tick. Too narrow a range for its size (values like 1e-320,
 * or 999999999999999.5 to .9) leaves tick steps that underflow or can't be
 * written, so it's widened around its middle. Version 2 only (def.ts).
 */
export function tickable([lo, hi]: [number, number]): [number, number] {
  const size = Math.max(Math.abs(lo), Math.abs(hi));
  if (hi - lo >= Math.max(size * 1e-9, 1e-250)) return [lo, hi];
  const pad = Math.max(size * 1e-6, 1);
  const mid = (lo + hi) / 2;
  return [mid - pad, mid + pad];
}

export interface StackSegment {
  start: number;
  end: number;
}

/** The values that are there: a null is a gap, not a zero */
export const present = (values: (number | null)[]): number[] =>
  values.filter((v): v is number => v !== null);

/**
 * Each series as its running total down the rows. A gap stays a gap and
 * adds nothing, so the total picks up where it left off.
 */
export function runningTotals<R extends { values: (number | null)[] }>(
  rows: R[]
): R[] {
  const totals: number[] = [];
  return rows.map((row) => ({
    ...row,
    values: row.values.map((value, s) => {
      if (value === null) return null;
      totals[s] = (totals[s] ?? 0) + value;
      return totals[s];
    }),
  }));
}

/**
 * Diverging stack: positive values accumulate upward from zero,
 * negative values accumulate downward. `start` <= `end` for every segment;
 * a gap is an empty segment.
 */
export function stackSegments(values: (number | null)[]): StackSegment[] {
  let positive = 0;
  let negative = 0;
  return values.map((value) => {
    if (value === null) return { start: positive, end: positive };
    if (value >= 0) {
      const segment = { start: positive, end: positive + value };
      positive += value;
      return segment;
    }
    const segment = { start: negative + value, end: negative };
    negative += value;
    return segment;
  });
}

/** Per-row stacked extremes: [positive total, negative total]. */
export function stackTotals(values: (number | null)[]): [number, number] {
  let positive = 0;
  let negative = 0;
  for (const value of present(values)) {
    if (value >= 0) positive += value;
    else negative += value;
  }
  return [positive, negative];
}
