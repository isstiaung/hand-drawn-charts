import type { ScaleContinuousNumeric } from "d3-scale";
import type { Chart } from "./def";
import {
  bandsFor,
  crosses,
  markObstacles,
  overlap,
  type Box,
  type MarksOptions,
  type Segment,
} from "./obstacles";
import { graphemes } from "./horizontal";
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
  /** Measures text (version 4 notes): the page's own, or the estimate */
  measure?: (texts: string[], size: number) => number[];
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
 * The point each note marks, in svg coordinates; null for a note whose
 * point is an empty cell, which isn't drawn
 */
export function notePoints(o: MarksOptions): ([number, number] | null)[] {
  const { chart, valueScale, centers } = o;
  const n = centers.length;
  const step = n > 1 ? centers[1] - centers[0] : 0;
  // Grouped bars put each series in its own sub-band, as groupedBar draws it
  const { band, sub } = bandsFor(o);

  // A fractional row falls between two rows' centres
  const rowPosition = (row: number) => {
    const i = Math.min(Math.floor(row), n - 1);
    return centers[i] + (row - i) * step;
  };

  return chart.notes.map((note) => {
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
    if (v === null) return null;

    const pos =
      whole && chart.chart === "grouped-bar"
        ? (band(note.row) ?? 0) + (sub(note.series) ?? 0) + sub.bandwidth() / 2
        : rowPosition(note.row);
    const [ax, ay] = o.horizontal ? [v, pos] : [pos, v];
    if (!Number.isFinite(ax) || !Number.isFinite(ay)) return null;
    return [ax, ay];
  });
}

/**
 * Draws each note: its text near the point, toward the plot's open middle,
 * and a hand-drawn arrow curving to the point. A note whose point is an
 * empty cell is left out.
 */
export function drawNotes(o: NotesOptions) {
  const { chart, sketch, text, out, plot } = o;
  if (chart.notes.length === 0) return;
  const points = notePoints(o);

  const { boxes, rows: boxRows, segments } = markObstacles(o);
  const right = plot.left + plot.width;
  const bottom = plot.top + plot.height;
  const placed: Box[] = [...(o.avoid?.boxes ?? [])];
  const soft = o.avoid?.segments ?? [];
  // Version 3 keeps notes well apart, and tries spots further out
  const v3 = chart.version >= 3;

  chart.notes.forEach((note, i) => {
    const whole = Number.isInteger(note.row);
    const point = points[i];
    if (!point) return;
    const [ax, ay] = point;

    if (chart.version >= 4) {
      // Version 6: a note on a bar knows its row, to keep to it
      const own =
        chart.version >= 6 && whole && chart.chart !== "line"
          ? ownRow(o, note.row, boxRows)
          : null;
      drawNoteV4(
        o,
        i,
        note.text,
        ax,
        ay,
        { boxes, segments, soft, placed },
        own
      );
      return;
    }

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

/** What version 6 knows about the bar a note points at */
interface OwnRow {
  row: number;
  /** The row each of the marks' boxes belongs to */
  boxRows: number[];
  /**
   * On sideways bars: the row's slot down the plot (its band and half the
   * gap on each side; the first and last rows' run on past the plot), and
   * half its bar's thickness
   */
  lane: { from: number; to: number; half: number } | null;
}

function ownRow(o: NotesOptions, row: number, boxRows: number[]): OwnRow {
  if (!o.horizontal) return { row, boxRows, lane: null };
  const { band, sub } = bandsFor(o);
  const gap = (band.step() - band.bandwidth()) / 2;
  const top = band(row) ?? 0;
  const grouped = o.chart.chart === "grouped-bar";
  return {
    row,
    boxRows,
    lane: {
      from: row === 0 ? -Infinity : top - gap,
      to:
        row === o.chart.rows.length - 1
          ? Infinity
          : top + band.bandwidth() + gap,
      half: (grouped ? sub.bandwidth() : band.bandwidth()) / 2,
    },
  };
}

/** Where marks, lines and written text already are, for a note to avoid */
interface Taken {
  boxes: Box[];
  segments: Segment[];
  /** Lines to keep off, less firmly: a target's */
  soft: Segment[];
  /** Text already written; the new note's box is added */
  placed: Box[];
}

/** How far a spot against its bar counts as being from its point */
const NEAR = 14;

/**
 * Version 6's weights for a note on a bar. Text over its own row's bars
 * costs what any mark always has; over another row's, three times that;
 * beside another row's bars on sideways bars, a little more than over its
 * own (so it would sooner cover its own bar than sit in a neighbour's row);
 * and an arrow across another row's bar, about a long arrow's worth.
 */
const OVER = { own: 2, other: 6, beside: 3, arrow: 300 };

/**
 * Version 7, on sideways bars, what text over its own bar counts. At
 * version 6's weight, a note whose bar ran to the plot's edge was written
 * on the bar. Over a solid bar, where it can't be read, it now counts for
 * more than anything but another row's bar; over a sketched fill, the same
 * as clear space beside a neighbour's bar, so the nearer of the two wins.
 */
const OVER_OWN_SIDEWAYS = { solid: 8, sketched: 3 };

/**
 * Version 7, an arrow across words already written: worth a longer arrow,
 * and less than setting the note's own words across a target's line
 */
const ARROW_OVER_WORDS = 100;

const area = (b: Box) => (b[2] - b[0]) * (b[3] - b[1]);

/** What a third line costs: worth it only to clear a real overlap */
const THIRD_LINE = 400;

/**
 * A note as three lines, split at the spaces that leave the longest line
 * shortest; null when it has too few words to split
 */
function threeLines(
  text: string,
  widthOf: (text: string) => number
): string[] | null {
  const words = text.split(" ").filter((w) => w !== "");
  // Past a paragraph, a third line wouldn't make it fit
  if (words.length < 3 || words.length > 40) return null;
  // Each word measured once: a line is about its words and the spaces
  const w = words.map(widthOf);
  const space = widthOf("n n") - 2 * widthOf("n") + widthOf("");
  const upTo = [0];
  for (const x of w) upTo.push(upTo[upTo.length - 1] + x + space);
  const line = (i: number, j: number) => upTo[j] - upTo[i];
  let best: [number, number] = [1, 2];
  let longest = Infinity;
  for (let i = 1; i < words.length - 1; i++) {
    for (let j = i + 1; j < words.length; j++) {
      const widest = Math.max(line(0, i), line(i, j), line(j, words.length));
      if (widest < longest) {
        longest = widest;
        best = [i, j];
      }
    }
  }
  return [
    words.slice(0, best[0]).join(" "),
    words.slice(best[0], best[1]).join(" "),
    words.slice(best[1]).join(" "),
  ];
}

/** A note longer than this share of the plot wraps onto two lines */
const WRAP_SHARE = 0.45;

/** Splits a note into one or two lines, each cut to fit `maxWidth` */
function noteLines(
  text: string,
  widthOf: (text: string) => number,
  maxWidth: number,
  wrapWidth: number
): string[] {
  const cut = (t: string) => {
    const w = widthOf(t);
    if (w <= maxWidth) return t;
    const g = graphemes(t);
    const keep = Math.max(1, Math.floor((g.length * maxWidth) / w) - 1);
    return `${g.slice(0, keep).join("")}…`;
  };
  const words = text.split(" ");
  if (widthOf(text) <= wrapWidth || words.length < 2) return [cut(text)];
  // The split at a space that leaves the longer line shortest
  let best = [text];
  let longest = Infinity;
  for (let k = 1; k < words.length; k++) {
    const lines = [words.slice(0, k).join(" "), words.slice(k).join(" ")];
    const widest = Math.max(...lines.map(widthOf));
    if (widest < longest) {
      longest = widest;
      best = lines;
    }
  }
  return best.map(cut);
}

/**
 * Version 4's note: one or two lines, as near its point as a clear spot
 * allows (it tries every side at growing distances, weighing distance
 * against what the text would cover), and an arrow that leaves from the
 * text's nearest edge and curves away from it, never through it.
 *
 * Version 6 (`own`): on bars, the note keeps to its own row. Text over
 * another row's bar, or beside it on sideways bars, where it would read as
 * that row's note, counts for more than text over its own; an arrow across
 * another row's bar counts too; and sideways bars offer spots right
 * against the bar, inside its row, close enough to need no arrow.
 *
 * Version 7: an arrow across words already written (a target's label, an
 * earlier note) counts against a spot, on every kind of chart; and on
 * sideways bars the note is no longer written over its own bar when
 * there's clear space off it.
 */
function drawNoteV4(
  o: NotesOptions,
  i: number,
  text: string,
  ax: number,
  ay: number,
  taken: Taken,
  own: OwnRow | null
) {
  const { plot, sketch, out } = o;
  const right = plot.left + plot.width;
  const bottom = plot.top + plot.height;
  // Measured where the page can, a touch generous for the halo
  const widthOf = (t: string) =>
    o.measure
      ? o.measure([t], o.fontSize)[0] + 4
      : graphemes(t).length * o.fontSize * o.letter;
  const lineGap = o.fontSize * 1.2;
  // Each side of the point, at growing distances: its box, and where its
  // text is anchored
  type Spot = {
    box: Box;
    anchor: "start" | "middle" | "end";
    d: number;
    lines: string[];
    /** What this way of writing it costs, before where it lands */
    extra: number;
    /** Straight after its bar's end, where it needs no arrow */
    after?: boolean;
  };
  const spots: Spot[] = [];
  const sides: [number, number][] = [
    [1, -1],
    [-1, -1],
    [1, 1],
    [-1, 1],
    [0, -1],
    [0, 1],
    [1, 0],
    [-1, 0],
  ];
  /** Adds the spots for the note written as these lines */
  const offer = (lines: string[], extra: number) => {
    const width = Math.max(...lines.map(widthOf));
    const height = o.fontSize * 1.05 + (lines.length - 1) * lineGap;
    // Kept inside the plot, as near as it can be
    const kept = (left: number, top: number): Box => {
      const l = Math.min(Math.max(left, plot.left + 2), right - 2 - width);
      const t = Math.min(
        Math.max(top, plot.top - o.fontSize * 0.5),
        bottom - 4 - height
      );
      return [l, t, l + width, t + height];
    };
    const add = (
      box: Box,
      anchor: Spot["anchor"],
      d: number,
      after?: boolean
    ) => spots.push({ box, anchor, d, lines, extra, after });
    if (own?.lane) {
      // Sideways bars, against the bar and in its own row: straight after
      // its end, then under it or over it, ending at its end or starting
      // there
      const { half } = own.lane;
      add(kept(ax + 12, ay - height / 2), "start", NEAR, true);
      for (const top of [ay + half + 3, ay - half - 3 - height]) {
        add(kept(ax - 8 - width, top), "end", NEAR);
        add(kept(ax + 8, top), "start", NEAR);
      }
    } else if (own) {
      // Upright bars: over the top of its own row's bars, as far away as
      // that is
      const top = Math.min(
        ...taken.boxes
          .filter((_, j) => own.boxRows[j] === own.row)
          .map((b) => b[1]),
        ay
      );
      add(
        kept(ax - width / 2, top - 8 - height),
        "middle",
        Math.max(NEAR, ay - top + 8)
      );
    }
    // Never so near that the arrow would be too short to read as one
    for (const d of [30, 40, 54, 72, 96, 128]) {
      for (const [dx, dy] of sides) {
        // The box's corner (or edge) nearest the point sits d away from it
        const left =
          dx > 0
            ? ax + d * 0.75
            : dx < 0
              ? ax - d * 0.75 - width
              : ax - width / 2;
        const top =
          dy > 0
            ? ay + d * 0.75
            : dy < 0
              ? ay - d * 0.75 - height
              : ay - height / 2;
        add(kept(left, top), dx > 0 ? "start" : dx < 0 ? "end" : "middle", d);
      }
    }
  };
  const usual = noteLines(
    text,
    widthOf,
    plot.width - 8,
    Math.max(plot.width * WRAP_SHARE, o.fontSize * 7)
  );
  offer(usual, 0);
  if (own?.lane && usual.length > 1) {
    // Version 6, sideways bars: a row is wide and short, so a note that
    // fits the plot on one line may stay on one
    offer(noteLines(text, widthOf, plot.width - 8, Infinity), 0);
  }
  // Version 6, upright bars: a note too wide for its column may take a
  // third line, to sit over its own bars and not a neighbour's
  if (own && !own.lane) {
    const narrow = threeLines(text, widthOf);
    if (
      narrow &&
      Math.max(...narrow.map(widthOf)) < Math.max(...usual.map(widthOf))
    ) {
      offer(narrow, THIRD_LINE);
    }
  }
  // The arrow's start: the point of the text's box nearest the point
  const startOf = (b: Box): [number, number] => [
    Math.min(Math.max(ax, b[0] - 3), b[2] + 3),
    Math.min(Math.max(ay, b[1] - 3), b[3] + 3),
  ];
  const arrowOf = (b: Box): Segment => {
    const [x, y] = startOf(b);
    const length = Math.hypot(ax - x, ay - y) || 1;
    const short = Math.max(0, length - 8) / length;
    return [
      [x, y],
      [x + (ax - x) * short, y + (ay - y) * short],
    ];
  };
  const v7 = o.chart.version >= 7;
  // Room for the halo, and for a hand-drawn line's wobble off its points
  const pad = 5;
  const score = ({ box, d, extra }: Spot) => {
    const grown: Box = [box[0] - pad, box[1] - pad, box[2] + pad, box[3] + pad];
    const point: Box = [ax - 6, ay - 6, ax + 6, ay + 6];
    const arrow = own || v7 ? arrowOf(box) : null;
    const overOwn =
      v7 && own?.lane
        ? OVER_OWN_SIDEWAYS[o.chart.fill === "solid" ? "solid" : "sketched"]
        : OVER.own;
    return (
      (own
        ? taken.boxes.reduce(
            (sum, b, j) =>
              sum +
              overlap(grown, b) *
                (own.boxRows[j] === own.row ? overOwn : OVER.other),
            0
          ) +
          // Beside another row's bars, it would read as that row's
          (own.lane
            ? (area(grown) -
                overlap(grown, [
                  -Infinity,
                  own.lane.from,
                  Infinity,
                  own.lane.to,
                ])) *
              OVER.beside
            : 0) +
          // Its arrow, straight from the text to just short of the point
          taken.boxes.filter(
            (b, j) => own.boxRows[j] !== own.row && crosses(arrow!, b)
          ).length *
            OVER.arrow
        : taken.boxes.reduce((sum, b) => sum + overlap(grown, b), 0) * 2) +
      taken.segments.filter((seg) => crosses(seg, grown)).length * 500 +
      taken.placed.reduce((sum, b) => sum + overlap(grown, b) * 40, 0) +
      // Version 7: its arrow keeps off words already written
      (v7
        ? taken.placed.filter((b) => crosses(arrow!, b)).length *
          ARROW_OVER_WORDS
        : 0) +
      taken.soft.filter((seg) => crosses(seg, grown)).length * 120 +
      // Never over the point itself
      overlap(grown, point) * 50 +
      // Nearer is better: a long arrow is worth avoiding
      d * 3 +
      extra
    );
  };
  // The lowest score; the first of equals
  const scores = spots.map(score);
  const best = spots[scores.indexOf(Math.min(...scores))];
  const box = best.box;
  taken.placed.push(box);

  const x =
    best.anchor === "start"
      ? box[0]
      : best.anchor === "end"
        ? box[2]
        : (box[0] + box[2]) / 2;
  best.lines.forEach((line, k) => {
    out.push(
      o.text(
        "annotation",
        {
          x,
          y: box[1] + o.fontSize * 0.8 + k * lineGap,
          "text-anchor": best.anchor,
        },
        line,
        o.halo ? HALO : {}
      )
    );
  });

  // The arrow leaves from the point of the text's box nearest the point
  const [sx, sy] = startOf(box);
  const dx = ax - sx;
  const dy = ay - sy;
  const length = Math.hypot(dx, dy);
  // Too short to read as an arrow: the text is right there (version 6
  // asks for a longer one, since it sets text against a bar)
  // Version 7, sideways bars: only text straight after its bar goes
  // without one. Under or over the bar's end, a short arrow says whose it
  // is when a neighbour's bar ends nearby
  if (v7 && own?.lane ? best.after || length < 8 : length < (own ? 14 : 8)) {
    return;
  }
  const ux = dx / length;
  const uy = dy / length;
  const ex = ax - ux * 6;
  const ey = ay - uy * 6;
  // It bows a little, to the side away from the text; straight if both
  // sides would cross it
  const inside = (px: number, py: number) =>
    px > box[0] && px < box[2] && py > box[1] && py < box[3];
  const through = (mx: number, my: number) => {
    for (let k = 1; k < 10; k++) {
      const t = k / 10;
      const px = (1 - t) ** 2 * sx + 2 * (1 - t) * t * mx + t * t * ex;
      const py = (1 - t) ** 2 * sy + 2 * (1 - t) * t * my + t * t * ey;
      if (inside(px, py)) return true;
    }
    return false;
  };
  const bend = Math.min(length / 6, 18);
  const cx = (box[0] + box[2]) / 2;
  const cy = (box[1] + box[3]) / 2;
  const options = [1, -1].map((side) => ({
    mx: (sx + ex) / 2 - uy * bend * side,
    my: (sy + ey) / 2 + ux * bend * side,
  }));
  // The side farther from the text's middle first
  options.sort(
    (a, b) =>
      Math.hypot(b.mx - cx, b.my - cy) - Math.hypot(a.mx - cx, a.my - cy)
  );
  const { mx, my } = options.find((c) => !through(c.mx, c.my)) ?? {
    mx: (sx + ex) / 2,
    my: (sy + ey) / 2,
  };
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
  const hx = ex - mx;
  const hy = ey - my;
  const h = Math.hypot(hx, hy) || 1;
  for (const [side, angle] of [
    ["a", 0.5],
    ["b", -0.5],
  ] as const) {
    const cos = Math.cos(Math.PI - angle);
    const sin = Math.sin(Math.PI - angle);
    out.push(
      sketch.line(
        `note-${i}-${side}`,
        ex,
        ey,
        ex + ((hx * cos - hy * sin) / h) * 8,
        ey + ((hx * sin + hy * cos) / h) * 8,
        { ...LEADER, roughness: 0.5 }
      )
    );
  }
}
