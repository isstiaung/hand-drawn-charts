import type { ScaleContinuousNumeric } from "d3-scale";
import type { Chart } from "./def";
import {
  crosses,
  markObstacles,
  overlap,
  type Box,
  type Segment,
} from "./obstacles";
import { notePoints } from "./notes";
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
  /**
   * Write the label here (default). Version 3 writes an upright chart's
   * label later, over the marks, with drawTargetLabel
   */
  label?: boolean;
}

/**
 * Draws the target as a dashed line with its label: "level" across the plot
 * at its value (upright along the bottom for horizontal bars), "pace"
 * rising through each row's share of it to the value at the last row.
 */
export function drawTarget(o: TargetOptions) {
  const { chart, sketch, text, out, plot, valueScale } = o;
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
    if (t.label && o.label !== false) {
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
  const points = pacePoints(o);
  out.push(sketch.linearPath("target", points, LINE));
  if (t.label && o.label !== false) {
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

/** A pace line's points: the plot's left edge, then every row's share */
function pacePoints(o: TargetOptions): [number, number][] {
  const { chart, plot, valueScale, centers } = o;
  const value = chart.target?.value ?? 0;
  const n = centers.length;
  const step = n > 1 ? centers[1] - centers[0] : plot.width;
  const edge = (plot.left - centers[0]) / step;
  return [
    [plot.left, valueScale(paceAt(value, n, edge))],
    ...centers.map((x, i): [number, number] => [
      x,
      valueScale(paceAt(value, n, i)),
    ]),
  ];
}

/**
 * Version 7, the room a label leaves around a point a note marks: how far
 * it reaches from the point, what each square pixel of the label inside it
 * costs, and the most one point can cost
 */
const NOTE_ROOM = { reach: 44, each: 0.5, most: 300 };

/**
 * Version 3: an upright chart's target label, written over the marks where
 * it crosses the fewest of them (at either end of a level line, or at the
 * end or middle of a pace line, above or below it), with a halo under
 * "app". Returns its box and the line's segments, for notes to avoid.
 */
export function drawTargetLabel(
  o: TargetOptions & {
    halo: Record<string, string | number>;
    /** A letter's width as a share of the font size */
    letter: number;
    /** Measures text (version 4): the page's own, or the estimate */
    measure?: (texts: string[], size: number) => number[];
  }
): { boxes: Box[]; segments: Segment[] } {
  const { chart, text, out, plot, valueScale } = o;
  const t = chart.target;
  if (!t || o.horizontal) return { boxes: [], segments: [] };
  const v6 = chart.version >= 6;
  // Version 7: the points the notes mark, to leave them room
  const marked =
    chart.version >= 7
      ? notePoints(o).filter((p): p is [number, number] => p !== null)
      : [];
  const right = plot.left + plot.width;
  const bottom = plot.top + plot.height;
  const line: [number, number][] =
    t.as === "level"
      ? [
          [plot.left, valueScale(t.value)],
          [right, valueScale(t.value)],
        ]
      : pacePoints(o);
  const segments = line.slice(1).map((p, i): Segment => [line[i], p]);
  if (!t.label) return { boxes: [], segments };

  const letter = o.fontSize * o.letter;
  const fit = Math.max(1, Math.floor((plot.width - 8) / letter));
  const chars = Array.from(t.label);
  const label =
    chars.length > fit ? `${chars.slice(0, fit - 1).join("")}…` : t.label;
  // Version 4 measures it where the page can
  const width =
    chart.version >= 4 && o.measure
      ? Math.min(o.measure([label], o.fontSize)[0] + 4, plot.width - 8)
      : Math.min(chars.length, fit) * letter;
  const size = o.fontSize;
  const low = (y: number) => y + size + 6 <= bottom - 2;

  // Spots in order of preference: where earlier versions put it first
  const last = chart.rows[chart.rows.length - 1].values;
  const reach =
    chart.chart === "stacked-bar"
      ? stackTotals(last)[0]
      : Math.max(-Infinity, ...present(last));
  const belowFirst = reach >= t.value;
  type Spot = { x: number; y: number; anchor: "start" | "middle" | "end" };
  const spots: Spot[] = [];
  const pair = (above: Spot, below: Spot | null) => {
    const two = belowFirst ? [below, above] : [above, below];
    for (const spot of two) if (spot) spots.push(spot);
  };
  if (t.as === "level") {
    const y = valueScale(t.value);
    const under = low(y) ? y + size + 6 : null;
    const at = (x: number, anchor: Spot["anchor"]) =>
      pair(
        { x, y: y - 6, anchor },
        under === null ? null : { x, y: under, anchor }
      );
    at(right - 4, "end");
    at(plot.left + 4, "start");
    at(plot.left + plot.width / 2, "middle");
  } else if (chart.version >= 4) {
    // Version 4: against the line, a corner of the label touching it, so
    // the line runs away from the text: above and to the left of a rising
    // line, below and to the right (mirrored for a falling one). Spots run
    // back from the line's end
    const rising = line[line.length - 1][1] <= line[0][1];
    const along = (f: number): [number, number] => {
      const x = line[0][0] + (line[line.length - 1][0] - line[0][0]) * f;
      const k = Math.max(
        1,
        line.findIndex(([px]) => px >= x)
      );
      const [x0, y0] = line[k - 1];
      const [x1, y1] = line[k] ?? line[k - 1];
      return [x, x1 === x0 ? y1 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0)];
    };
    // Version 6: a spot whose label would run past the plot's side moves
    // back along the line until it fits, still touching it
    const first = line[0][0];
    const end = line[line.length - 1][0];
    const span = end - first;
    const fitted = (x: number, anchor: "start" | "end") => {
      if (!v6 || span <= 0) return x;
      return anchor === "end"
        ? Math.min(Math.max(x, plot.left + 6 + width), end)
        : Math.max(Math.min(x, right - 6 - width), first);
    };
    const spotAt = (f: number, anchor: "start" | "end", dy: number): Spot => {
      const [x0] = along(f);
      const x = fitted(x0, anchor);
      const [, y] = x === x0 ? along(f) : along((x - first) / span);
      return { x: anchor === "end" ? x - 4 : x + 4, y: y + dy, anchor };
    };
    for (const f of [1, 0.85, 0.7, 0.55, 0.4]) {
      pair(
        spotAt(f, rising ? "end" : "start", -5),
        spotAt(f, rising ? "start" : "end", size + 2)
      );
    }
  } else {
    const [x, y] = line[line.length - 1];
    // Below a rising line, the line is lower under the label's left end
    // than at its right, so the label drops by that much more to clear it
    const [x0, y0] = line[line.length - 2] ?? line[0];
    const slope = x > x0 ? Math.max(0, (y0 - y) / (x - x0)) : 0;
    pair(
      { x: x - 6, y: y - 8, anchor: "end" },
      low(y)
        ? { x: x - 6, y: y + size + 6 + slope * (width + 6), anchor: "end" }
        : null
    );
    const [mx, my] = line[Math.ceil(line.length / 2)] ?? line[0];
    pair(
      { x: mx - 6, y: my - 8, anchor: "end" },
      low(my) ? { x: mx + 6, y: my + size + 6, anchor: "start" } : null
    );
  }

  const marks = markObstacles(o);
  const boxOf = ({ x, y, anchor }: Spot): Box => {
    const left =
      anchor === "end" ? x - width : anchor === "middle" ? x - width / 2 : x;
    return [left, y - size * 0.8, left + width, y + size * 0.25];
  };
  let best: { spot: Spot; score: number } | null = null;
  spots.forEach((spot, i) => {
    const box = boxOf(spot);
    const within = overlap(box, [plot.left, plot.top - size, right, bottom]);
    // Before version 6 a label inside the plot scored below zero here (its
    // box is a little taller than `size`), which hid most of what crossing
    // a series' line cost: it could land on one with clear room nearby
    const outside = v6
      ? Math.max(0, (box[2] - box[0]) * (box[3] - box[1]) - within)
      : width * size - within;
    // Version 6 leaves a hand-drawn line room to waver
    const near: Box = v6
      ? [box[0] - 3, box[1] - 3, box[2] + 3, box[3] + 3]
      : box;
    const score =
      marks.boxes.reduce((sum, b) => sum + overlap(box, b), 0) +
      marks.segments.filter((seg) => crosses(seg, near)).length * 400 +
      outside * 2 +
      // Version 7: a note is written by the point it marks, with an arrow
      // to it, so a label there would be in its way. Worth less than
      // crossing a line: the note may still find a way round
      marked.reduce(
        (sum, [px, py]) =>
          sum +
          Math.min(
            NOTE_ROOM.most,
            overlap(near, [
              px - NOTE_ROOM.reach,
              py - NOTE_ROOM.reach,
              px + NOTE_ROOM.reach,
              py + NOTE_ROOM.reach,
            ]) * NOTE_ROOM.each
          ),
        0
      ) +
      i;
    if (!best || score < best.score) best = { spot, score };
  });
  const { spot } = best!;
  out.push(
    text(
      "annotation",
      { x: spot.x, y: spot.y, "text-anchor": spot.anchor },
      label,
      o.halo
    )
  );
  return { boxes: [boxOf(spot)], segments };
}
