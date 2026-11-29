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

/**
 * Y tick labels: abbreviated ("500K", "1.5M") once values reach five digits so
 * labels stay narrow, plain numbers below that. Precision follows the tick
 * step, so neighbouring ticks never format identically.
 */
export function tickFormatter(
  scale: ScaleLinear<number, number>,
  count: number,
  /** Appended after any abbreviation: "%", " km" */
  unit = ""
): (value: number) => string {
  const [lo, hi] = scale.domain();
  const max = Math.max(Math.abs(lo), Math.abs(hi));
  const tickValues = scale.ticks(count);
  const tickStep =
    tickValues.length > 1 ? Math.abs(tickValues[1] - tickValues[0]) : max;
  // Fixed notation stops at 20 decimals, so tiny steps would all read "0"
  if (tickStep > 0 && tickStep < 1e-15) {
    const exponent = format(".3~e");
    return (value) => tidy(exponent(value)) + unit;
  }
  if (max < 10_000) {
    const plain = scale.tickFormat(count, ",~f");
    return (value) => tidy(plain(value)) + unit;
  }

  // Unlike scale.tickFormat's "s", this picks a suffix per value ("500K",
  // "1M") rather than one shared suffix ("0.5M", "1M")
  const ticks = scale.ticks(count);
  const step = ticks.length > 1 ? Math.abs(ticks[1] - ticks[0]) : max;
  const abbreviated = format(`.${precisionRound(step, max)}~s`);
  return (value) => tidy(abbreviated(value)) + unit;
}

/**
 * Tick labels on a log axis: abbreviated from 10,000 up ("10K", "1M"),
 * plain from 0.001 up ("0.5", "0.001"), and as a power of ten below that
 * ("1e-9"), where plain decimals would run long.
 */
export function logTickFormatter(unit = ""): (value: number) => string {
  const big = format("~s");
  const plain = format(",~r");
  const tiny = format("~e");
  return (value) => {
    const label =
      value >= 10_000
        ? big(value)
        : value >= 0.001
          ? plain(value)
          : tiny(value);
    return tidy(label) + unit;
  };
}

const valueFormat = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 6,
});

/** Full-precision value for tooltips and screen readers */
export function formatValue(value: number): string {
  return valueFormat.format(value);
}
