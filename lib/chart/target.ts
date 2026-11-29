import type { ScaleContinuousNumeric } from "d3-scale";
import type { Chart } from "./def";
import { present, stackTotals } from "./scales";
import type { Plot } from "./renderers/types";
import type { Sketch } from "./sketch";
import type { MakeText } from "./text";
import type { SvgElement } from "./tree";

const LINE = {
  stroke: "target" as const,
  strokeWidth: 1.5,
  roughness: 0.6,
  // One stroke, so the dashes stay dashes
  disableMultiStroke: true,
  strokeLineDash: [7, 5],
};

/**
 * On pace, row i (counting from 0) has (i + 1) / n of the target done: a
 * running total's target, spread evenly over the rows.
 */
const paceAt = (value: number, rows: number, index: number) =>
  (value * (index + 1)) / rows;

/**
 * Values the axis must reach to show the target. A pace line starts at the
 * plot's left edge, half a step before the first point on a line chart;
 * bars already reach zero.
 */
export function targetValues(chart: Chart): number[] {
  const t = chart.target;
  if (!t) return [];
  if (t.as === "level") return [t.value];
  return [
    t.value,
    chart.chart === "line" ? paceAt(t.value, chart.rows.length, -0.5) : 0,
  ];
}

interface TargetOptions {
  chart: Chart;
  sketch: Sketch;
  text: MakeText;
  out: SvgElement[];
  plot: Plot;
  valueScale: ScaleContinuousNumeric<number, number>;
  /** Each row's centre along the row axis */
  centers: number[];
  horizontal: boolean;
  /** The annotation size, to set a label below its line */
  fontSize: number;
  /** The drawing's width, to keep a label inside it */
  width: number;
}

/**
 * Draws the target as a dashed line with its label: "level" across the plot
 * at its value (upright along the bottom for horizontal bars), "pace"
 * rising through each row's share of it to the value at the last row.
 */
export function drawTarget(o: TargetOptions) {
  const { chart, sketch, text, out, plot, valueScale, centers } = o;
  const target = chart.target;
  if (!target) return;
  // A label longer than the plot is wide is cut to fit, ending in "…"
  const fit = Math.max(1, Math.floor((plot.width - 8) / (o.fontSize * 0.6)));
  const chars = Array.from(target.label);
  const t =
    chars.length > fit
      ? { ...target, label: `${chars.slice(0, fit - 1).join("")}…` }
      : target;
  const right = plot.left + plot.width;
  const bottom = plot.top + plot.height;
  // A label sits above its line unless the last row's data reaches past
  // the target there, in which case it goes below, out of the data's way
  // A stack reaches as far as its total
  const last = chart.rows[chart.rows.length - 1].values;
  const reach =
    chart.chart === "stacked-bar"
      ? stackTotals(last)[0]
      : Math.max(-Infinity, ...present(last));
  const below = reach >= t.value;
  // ...but never down onto the axis and its labels
  const labelY = (y: number) =>
    below && y + o.fontSize + 6 <= bottom - 2
      ? y + o.fontSize + 6
      : y - (t.as === "pace" ? 8 : 6);

  if (t.as === "level" && o.horizontal) {
    const x = valueScale(t.value);
    out.push(sketch.line("target", x, plot.top, x, bottom, LINE));
    if (t.label) {
      // Centred over its line, unless that would run past an edge
      const half = (Array.from(t.label).length * o.fontSize * 0.6) / 2;
      const anchor =
        x + half > o.width - 2 ? "end" : x - half < 2 ? "start" : "middle";
      out.push(
        text(
          "annotation",
          { x, y: plot.top - 6, "text-anchor": anchor },
          t.label
        )
      );
    }
    return;
  }

  if (t.as === "level") {
    const y = valueScale(t.value);
    out.push(sketch.line("target", plot.left, y, right, y, LINE));
    if (t.label) {
      out.push(
        text(
          "annotation",
          { x: right - 4, y: labelY(y), "text-anchor": "end" },
          t.label
        )
      );
    }
    return;
  }

  // Pace: through every row's share, from the plot's left edge
  const n = centers.length;
  const step = n > 1 ? centers[1] - centers[0] : plot.width;
  const edge = (plot.left - centers[0]) / step;
  const points: [number, number][] = [
    [plot.left, valueScale(paceAt(t.value, n, edge))],
    ...centers.map((x, i): [number, number] => [
      x,
      valueScale(paceAt(t.value, n, i)),
    ]),
  ];
  out.push(sketch.linearPath("target", points, LINE));
  if (t.label) {
    const [x, y] = points[points.length - 1];
    // Below a rising line, the line is lower under the label's left end
    // than at its right, so the label drops by that much more to clear it
    const [x0, y0] = points[points.length - 2] ?? points[0];
    const slope = x > x0 ? Math.max(0, (y0 - y) / (x - x0)) : 0;
    const width = Array.from(t.label).length * o.fontSize * 0.6;
    out.push(
      text(
        "annotation",
        {
          x: x - 6,
          y: below ? labelY(y) + slope * (width + 6) : labelY(y),
          "text-anchor": "end",
        },
        t.label
      )
    );
  }
}
