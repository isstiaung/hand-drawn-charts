import type { ScaleContinuousNumeric } from "d3-scale";
import type { Chart } from "./def";
import {
  bandsFor,
  crosses,
  markObstacles,
  overlap,
  type Box,
  type Segment,
} from "./obstacles";
import type { Plot } from "./renderers/types";
import { stackSegments } from "./scales";
import type { Sketch } from "./sketch";
import type { MakeText } from "./text";
import type { SvgElement } from "./tree";

interface NotesOptions {
  chart: Chart;
  sketch: Sketch;
  text: MakeText;
  out: SvgElement[];
  plot: Plot;
  valueScale: ScaleContinuousNumeric<number, number>;
  /** Each row's centre along the row axis, as drawn */
  centers: number[];
  horizontal: boolean;
  fontSize: number;
  /** Paint a white halo behind the text, so it reads over marks ("app") */
  halo: boolean;
  /** A letter's width as a share of the font size, a little generous */
  letter: number;
  /** Text already written (a target's label) and lines to keep off */
  avoid?: { boxes: Box[]; segments: Segment[] };
}

/** Text drawn over marks keeps a halo of the paper colour around it */
export const HALO = {
  stroke: "white",
  "stroke-width": 4,
  "stroke-linejoin": "round",
  "paint-order": "stroke",
};

const LEADER = {
  stroke: "annot" as const,
  strokeWidth: 1.25,
  roughness: 0.9,
};

/** How far a note's text sits from its point, along each axis */
const OFFSET = { across: 38, along: 34 };

/**
 * The value a note points at in its row: its own `value`, or what the
 * chart draws for the series there (a stacked segment's outer end).
 * Null when there's nothing there: an empty cell.
 */
function noteValue(chart: Chart, row: number, series: number): number | null {
  const values = chart.rows[row].values;
  if (chart.chart !== "stacked-bar") return values[series];
  const value = values[series];
  if (value === null) return null;
  const segment = stackSegments(values)[series];
  return value >= 0 ? segment.end : segment.start;
}

/**
 * Draws each note: its text near the point, toward the plot's open middle,
 * and a hand-drawn arrow curving to the point. A note whose point is an
 * empty cell is left out.
 */
export function drawNotes(o: NotesOptions) {
  const { chart, sketch, text, out, plot, valueScale, centers } = o;
  if (chart.notes.length === 0) return;
  const n = centers.length;
  const step = n > 1 ? centers[1] - centers[0] : 0;
  // Grouped bars put each series in its own sub-band, as groupedBar draws it
  const { band, sub } = bandsFor(o);

  // A fractional row falls between two rows' centres
  const rowPosition = (row: number) => {
    const i = Math.min(Math.floor(row), n - 1);
    return centers[i] + (row - i) * step;
  };

  const { boxes, segments } = markObstacles(o);
  const right = plot.left + plot.width;
  const bottom = plot.top + plot.height;
  const placed: Box[] = [...(o.avoid?.boxes ?? [])];
  const soft = o.avoid?.segments ?? [];
  // Version 3 keeps notes well apart, and tries spots further out
  const v3 = chart.version >= 3;

  chart.notes.forEach((note, i) => {
    const whole = Number.isInteger(note.row);
    // Where the point is along the value axis, in pixels
    let v: number | null = null;
    if (note.value !== null) {
      v = valueScale(note.value);
    } else if (whole) {
      const value = noteValue(chart, note.row, note.series);
      if (value !== null) v = valueScale(value);
    } else {
      // Between rows: where the drawn line runs, so interpolate the two
      // points' pixels (on a log axis the values would land off the line)
      const a = noteValue(chart, Math.floor(note.row), note.series);
      const b = noteValue(chart, Math.ceil(note.row), note.series);
      if (a !== null && b !== null) {
        const t = note.row - Math.floor(note.row);
        v = valueScale(a) + (valueScale(b) - valueScale(a)) * t;
      }
    }
    if (v === null) return;

    const pos =
      whole && chart.chart === "grouped-bar"
        ? (band(note.row) ?? 0) + (sub(note.series) ?? 0) + sub.bandwidth() / 2
        : rowPosition(note.row);
    const [ax, ay] = o.horizontal ? [v, pos] : [pos, v];
    if (!Number.isFinite(ax) || !Number.isFinite(ay)) return;

    // Try eight spots around the point (four diagonals, near and far) and
    // take the one whose text crosses the fewest marks, other notes and
    // edges; ties go to the open middle, then to the nearer spot
    const letter = o.fontSize * o.letter;
    const graphemes =
      typeof Intl !== "undefined" && "Segmenter" in Intl
        ? Array.from(new Intl.Segmenter().segment(note.text), (g) => g.segment)
        : Array.from(note.text);
    // Longer than the plot is wide: cut it to fit, ending in "…"
    const fit = Math.max(1, Math.floor((plot.width - 8) / letter));
    const shown =
      graphemes.length > fit
        ? `${graphemes.slice(0, Math.max(1, fit - 1)).join("")}…`
        : note.text;
    const width = Math.min(graphemes.length, fit) * letter;
    const height = o.fontSize;
    const middleX = ax > plot.left + plot.width / 2 ? -1 : 1;
    const middleY = ay < plot.top + plot.height * 0.35 ? 1 : -1;
    let best: { tx: number; ty: number; dirX: number; score: number } | null =
      null;
    for (const far of v3 ? [1, 1.8, 2.6] : [1, 1.8]) {
      for (const dirX of [middleX, -middleX]) {
        for (const dirY of [middleY, -middleY]) {
          const tx = Math.min(
            Math.max(ax + dirX * OFFSET.across * far, plot.left + 2),
            right - 2
          );
          const ty = Math.min(
            Math.max(
              ay + dirY * OFFSET.along * far + (dirY > 0 ? height : 0),
              plot.top + height
            ),
            bottom - 4
          );
          const left = dirX < 0 ? tx - width : tx;
          const textBox: Box = [
            left,
            ty - height * 0.8,
            left + width,
            ty + height * 0.25,
          ];
          const outside =
            width * height -
            overlap(textBox, [plot.left, plot.top - height, right, bottom]);
          const score =
            boxes.reduce((sum, b) => sum + overlap(textBox, b), 0) +
            segments.filter((seg) => crosses(seg, textBox)).length * 400 +
            placed.reduce(
              (sum, b) => sum + overlap(textBox, b) * (v3 ? 40 : 4),
              0
            ) +
            soft.filter((seg) => crosses(seg, textBox)).length * 100 +
            outside * 2 +
            (dirX === middleX ? 0 : 1) +
            (dirY === middleY ? 0 : 1) +
            (far > 1.8 ? 60 : far > 1 ? 30 : 0);
          if (!best || score < best.score) best = { tx, ty, dirX, score };
        }
      }
    }
    // Kept inside the plot: a box hanging past an edge moves back in
    const picked = best!;
    const dirX = picked.dirX;
    const ty = picked.ty;
    const tx =
      dirX < 0
        ? Math.max(picked.tx, plot.left + width)
        : Math.min(picked.tx, right - width);
    const left = dirX < 0 ? tx - width : tx;
    placed.push([left, ty - height * 0.8, left + width, ty + height * 0.25]);
    out.push(
      text(
        "annotation",
        { x: tx, y: ty, "text-anchor": dirX < 0 ? "end" : "start" },
        shown,
        o.halo ? HALO : {}
      )
    );

    // From the text's near edge, curving a little, to just short of the point
    const sx = tx - dirX * 4;
    const sy = ty - o.fontSize * 0.35;
    const dx = ax - sx;
    const dy = ay - sy;
    const length = Math.hypot(dx, dy);
    if (length < 12) return;
    const ux = dx / length;
    const uy = dy / length;
    const ex = ax - ux * 5;
    const ey = ay - uy * 5;
    // Bend sideways by a sixth of the length, always the same way round
    const bend = length / 6;
    const mx = (sx + ex) / 2 - uy * bend;
    const my = (sy + ey) / 2 + ux * bend;
    out.push(
      sketch.curve(
        `note-${i}`,
        [
          [sx, sy],
          [mx, my],
          [ex, ey],
        ],
        LEADER
      )
    );

    // Arrowhead: two short strokes back from the tip, along the curve's end
    const hx = ex - mx;
    const hy = ey - my;
    const h = Math.hypot(hx, hy) || 1;
    for (const [side, angle] of [
      ["a", 0.5],
      ["b", -0.5],
    ] as const) {
      const cos = Math.cos(Math.PI - angle);
      const sin = Math.sin(Math.PI - angle);
      const bx = ((hx * cos - hy * sin) / h) * 8;
      const by = ((hx * sin + hy * cos) / h) * 8;
      out.push(
        sketch.line(`note-${i}-${side}`, ex, ey, ex + bx, ey + by, {
          ...LEADER,
          roughness: 0.5,
        })
      );
    }
  });
}
