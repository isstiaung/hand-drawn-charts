import { scaleBand, type ScaleContinuousNumeric } from "d3-scale";
import type { Chart } from "./def";
import type { Plot } from "./renderers/types";
import { stackSegments } from "./scales";

/** What's drawn where, for text to keep clear of */
export interface MarksOptions {
  chart: Chart;
  plot: Plot;
  valueScale: ScaleContinuousNumeric<number, number>;
  /** Each row's centre along the row axis, as drawn */
  centers: number[];
  horizontal: boolean;
}

/** Rows' bands, and each series' sub-band within one, as the bars draw them */
export function bandsFor(o: Omit<MarksOptions, "valueScale" | "centers">) {
  const { chart, plot } = o;
  const along: [number, number] = o.horizontal
    ? [plot.top, plot.top + plot.height]
    : [plot.left, plot.left + plot.width];
  const band = scaleBand<number>()
    .domain(chart.rows.map((_, i) => i))
    .range(along)
    .padding(0.3);
  const sub = scaleBand<number>()
    .domain(chart.series.map((_, i) => i))
    .range([0, band.bandwidth()])
    .padding(0.05);
  return { band, sub };
}

export type Box = [number, number, number, number];
export type Segment = [[number, number], [number, number]];

export const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) *
  Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));

const inside = ([x, y]: [number, number], b: Box) =>
  x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];

/** Whether a segment crosses a box: an end inside, or crossing an edge */
export function crosses([p, q]: Segment, b: Box): boolean {
  if (inside(p, b) || inside(q, b)) return true;
  const edges: Segment[] = [
    [
      [b[0], b[1]],
      [b[2], b[1]],
    ],
    [
      [b[2], b[1]],
      [b[2], b[3]],
    ],
    [
      [b[2], b[3]],
      [b[0], b[3]],
    ],
    [
      [b[0], b[3]],
      [b[0], b[1]],
    ],
  ];
  const side = (
    a: [number, number],
    c: [number, number],
    d: [number, number]
  ) => Math.sign((c[0] - a[0]) * (d[1] - a[1]) - (c[1] - a[1]) * (d[0] - a[0]));
  return edges.some(
    ([c, d]) =>
      side(p, q, c) !== side(p, q, d) && side(c, d, p) !== side(c, d, q)
  );
}

/**
 * What a note's text should keep clear of: every bar (or stacked segment)
 * as a box, every line as its segments and points, in svg coordinates.
 */
export function markObstacles(o: MarksOptions): {
  boxes: Box[];
  /** The row each box belongs to, on bar charts (a line's points have none) */
  rows: number[];
  segments: Segment[];
} {
  const { chart, valueScale, centers } = o;
  const { band, sub } = bandsFor(o);
  const bandwidth = band.bandwidth();
  const subwidth = sub.bandwidth();
  const boxes: Box[] = [];
  const rows: number[] = [];
  const segments: Segment[] = [];
  // A box from a span along the rows and two values, in either orientation
  const box = (
    row: number,
    at: number,
    width: number,
    v0: number,
    v1: number
  ) => {
    rows.push(row);
    const a = valueScale(v0);
    const b = valueScale(v1);
    const [lo, hi] = [Math.min(a, b), Math.max(a, b)];
    boxes.push(
      o.horizontal ? [lo, at, hi, at + width] : [at, lo, at + width, hi]
    );
  };
  const point = (row: number, v: number): [number, number] =>
    o.horizontal
      ? [valueScale(v), centers[row]]
      : [centers[row], valueScale(v)];

  if (chart.chart === "line") {
    chart.series.forEach((_, s) => {
      let last: [number, number] | null = null;
      chart.rows.forEach((row, r) => {
        const v = row.values[s];
        if (v === null) {
          last = null;
          return;
        }
        const p = point(r, v);
        boxes.push([p[0] - 5, p[1] - 5, p[0] + 5, p[1] + 5]);
        if (last) segments.push([last, p]);
        last = p;
      });
    });
  } else if (chart.chart === "stacked-bar") {
    chart.rows.forEach((row, r) =>
      stackSegments(row.values).forEach((seg) => {
        if (seg.end > seg.start)
          box(r, band(r) ?? 0, bandwidth, seg.start, seg.end);
      })
    );
  } else {
    chart.rows.forEach((row, r) =>
      row.values.forEach((v, s) => {
        if (v !== null) box(r, (band(r) ?? 0) + (sub(s) ?? 0), subwidth, 0, v);
      })
    );
  }
  return { boxes, rows, segments };
}
