import { format, precisionRound } from "d3-format";
import type { ScaleLinear } from "d3-scale";

function tidy(label: string): string {
  return (
    label
      // d3 emits U+2212 for minus, which the chart font lacks
      .replace("\u2212", "-")
      .replace(/k$/, "K")
      .replace(/G$/, "B")
  );
}

/** Writes a unit with a number's label */
export type Unit = string | ((label: string) => string);

export const affix = (unit: Unit) =>
  typeof unit === "string" ? (label: string) => label + unit : unit;

/**
 * A unit as version 3 writes it. After the number, a unit starting with a
 * letter is spaced from it ("60K INR", "80 books") and a sign isn't ("50%",
 * "20°C", "3x"); before it, a currency sign hugs the number ("$10K",
 * "-$5K") and a word is spaced ("INR 60K"). A space already in the unit is
 * kept as given.
 */
export function placeUnit(
  unit: string,
  before: boolean
): (label: string) => string {
  if (!unit) return (label) => label;
  if (before) {
    const gap = /\p{L}$/u.test(unit) ? " " : "";
    return (label) =>
      label.startsWith("-")
        ? `-${unit}${gap}${label.slice(1)}`
        : `${unit}${gap}${label}`;
  }
  const gap = /^\p{L}/u.test(unit) && unit !== "x" ? " " : "";
  return (label) => `${label}${gap}${unit}`;
}

/**
 * Y tick labels: abbreviated ("500K", "1.5M") once values reach five digits so
 * labels stay narrow, plain numbers below that. Precision follows the tick
 * step, so neighbouring ticks never format identically.
 */
export function tickFormatter(
  scale: ScaleLinear<number, number>,
  count: number,
  /** Appended after any abbreviation ("%", " km"), or placed (placeUnit) */
  unit: Unit = ""
): (value: number) => string {
  const withUnit = affix(unit);
  const [lo, hi] = scale.domain();
  const max = Math.max(Math.abs(lo), Math.abs(hi));
  const tickValues = scale.ticks(count);
  const tickStep =
    tickValues.length > 1 ? Math.abs(tickValues[1] - tickValues[0]) : max;
  // Fixed notation stops at 20 decimals, so tiny steps would all read "0"
  if (tickStep > 0 && tickStep < 1e-15) {
    const exponent = format(".3~e");
    return (value) => withUnit(tidy(exponent(value)));
  }
  if (max < 10_000) {
    const plain = scale.tickFormat(count, ",~f");
    return (value) => withUnit(tidy(plain(value)));
  }

  // Unlike scale.tickFormat's "s", this picks a suffix per value ("500K",
  // "1M") rather than one shared suffix ("0.5M", "1M")
  const ticks = scale.ticks(count);
  const step = ticks.length > 1 ? Math.abs(ticks[1] - ticks[0]) : max;
  const abbreviated = format(`.${precisionRound(step, max)}~s`);
  return (value) => withUnit(tidy(abbreviated(value)));
}

/**
 * Tick labels on a log axis: abbreviated from 10,000 up ("10K", "1M"),
 * plain from 0.001 up ("0.5", "0.001"), and as a power of ten below that
 * ("1e-9"), where plain decimals would run long. Version 3 writes decimals
 * down to a billionth ("0.0000001"): fewer readers know "1e-7".
 */
export function logTickFormatter(
  unit: Unit = "",
  version = 1
): (value: number) => string {
  const withUnit = affix(unit);
  const big = format("~s");
  const plain = format(",~r");
  const tiny = format("~e");
  const smallest = version >= 3 ? 1e-9 : 0.001;
  return (value) => {
    const label =
      value >= 10_000
        ? big(value)
        : value >= 0.001
          ? plain(value)
          : value >= smallest * (1 - 1e-9)
            ? // Enough places for the first digit, and two after it
              format(`.${Math.min(20, Math.ceil(-Math.log10(value)) + 2)}~f`)(
                value
              )
            : tiny(value);
    return withUnit(tidy(label));
  };
}

const valueFormat = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 6,
});

/** Full-precision value for tooltips and screen readers */
export function formatValue(value: number): string {
  return valueFormat.format(value);
}
