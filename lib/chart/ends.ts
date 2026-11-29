import type { Chart } from "./def";

/** Version 4's axis rules, from the definition (axisEnds) */
export interface AxisEnds {
  ends: (domain: [number, number], zeroBaseline: boolean) => [number, number];
  /** A word unit is written once, on the last tick */
  once: boolean;
}

/**
 * Version 4: the axis runs to `min` and `max` where given (and on to any
 * value beyond them), and an axis of percentages stops at 0% and 100% when
 * the data does, rather than padding past them.
 */
export function axisEnds(chart: Chart, values: number[]): AxisEnds {
  const percent = chart.unit.trim() === "%";
  const unit = chart.unit.trim();
  const word = chart.unitBefore ? /\p{L}$/u : /^\p{L}/u;
  return {
    once:
      chart.unitTicks === "last" ||
      (chart.unitTicks === null && word.test(unit) && unit !== "x"),
    ends: ([lo, hi], zeroBaseline) => {
      if (percent && chart.max === null && values.every((v) => v <= 100)) {
        hi = Math.min(hi, 100);
      }
      if (percent && chart.min === null && values.every((v) => v >= 0)) {
        lo = Math.max(lo, 0);
      }
      if (chart.min !== null) lo = Math.min(chart.min, ...values);
      if (chart.max !== null) hi = Math.max(chart.max, ...values);
      // Bars stand on zero, so the axis always reaches it
      if (zeroBaseline) {
        lo = Math.min(lo, 0);
        hi = Math.max(hi, 0);
      }
      return lo < hi ? [lo, hi] : [lo, lo + 1];
    },
  };
}

/** Writes the unit on the last (highest) tick only, where `ticks` is given */
export function unitOnce(
  full: (value: number) => string,
  bare: (value: number) => string,
  ticks: number[] | null
): (value: number) => string {
  if (!ticks || ticks.length === 0) return full;
  const last = Math.max(...ticks);
  return (value) => (value === last ? full(value) : bare(value));
}
