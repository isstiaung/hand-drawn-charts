import type { Chart } from "./def";
import { pickedInk } from "./paint";
import type { Sketch } from "./sketch";
import type { FontSizes, MakeText } from "./text";
import { el, type SvgElement } from "./tree";

/** A part's slot: its bounding box, and its outline for a hover target */
export interface PartSlot {
  label: string;
  x: number;
  width: number;
  top: number;
  bottom: number;
  /** The part's outline in svg units, one subpath per slice or cell */
  d: string;
}

interface PartsOptions {
  chart: Chart;
  width: number;
  height: number;
  /** Room taken above by the title */
  top: number;
  sizes: FontSizes;
  sketch: Sketch;
  text: MakeText;
  out: SvgElement[];
  hachureAngle: (part: number) => number;
  num: (value: number) => string;
}

/** A waffle is ten by ten: a cell per hundredth */
const CELLS = 100;

/**
 * Each part's share of `cells`, adding up to exactly `cells` (largest
 * remainder: round down, then hand the leftovers to the biggest
 * remainders). Empty and zero parts get none; a whole of zero, none at all.
 */
export function cellCounts(values: (number | null)[], cells = CELLS): number[] {
  const parts = values.map((v) => (v !== null && v > 0 ? v : 0));
  const total = parts.reduce((a, b) => a + b, 0);
  if (total <= 0) return parts.map(() => 0);
  const exact = parts.map((v) => (v / total) * cells);
  const counts = exact.map(Math.floor);
  let left = cells - counts.reduce((a, b) => a + b, 0);
  const order = exact
    .map((v, i) => [v - Math.floor(v), i] as const)
    .sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, i] of order) {
    if (left <= 0) break;
    if (parts[i] > 0) {
      counts[i]++;
      left--;
    }
  }
  return counts;
}

/**
 * Draws each series as a whole of the rows' parts, side by side: a donut
 * of slices, or a waffle of a hundred cells. Colour follows the part, so
 * the legend lists rows. Returns a slot per part with its outline.
 */
export function drawParts(o: PartsOptions): { slots: PartSlot[] } {
  const { chart, sketch, text, out, sizes, num } = o;
  const wholes = chart.series.length;
  // A name under each whole when there's more than one
  const nameBand = wholes > 1 ? Math.round(sizes.category * 2) : 0;
  const top = o.top;
  const bottom = o.height - 8 - nameBand;
  const columnWidth = (o.width - 20) / wholes;
  const size = Math.min(columnWidth, bottom - top) * 0.9;
  if (!(size > 0)) {
    throw new RangeError(
      `Chart: ${o.width} × ${o.height} leaves no room to plot`
    );
  }

  const outlines: string[][] = chart.rows.map(() => []);
  const boxes = chart.rows.map(() => ({
    x0: Infinity,
    y0: Infinity,
    x1: -Infinity,
    y1: -Infinity,
  }));
  const grow = (part: number, x: number, y: number) => {
    const b = boxes[part];
    b.x0 = Math.min(b.x0, x);
    b.y0 = Math.min(b.y0, y);
    b.x1 = Math.max(b.x1, x);
    b.y1 = Math.max(b.y1, y);
  };
  const path = (points: [number, number][]) =>
    `M${points.map(([x, y]) => `${num(x)} ${num(y)}`).join("L")}Z`;

  chart.series.forEach((name, s) => {
    const cx = 10 + columnWidth * (s + 0.5);
    const cy = (top + bottom) / 2;
    const values = chart.rows.map((row) => row.values[s]);
    const group: SvgElement[] = [];

    if (chart.chart === "waffle") {
      const counts = cellCounts(values);
      const cell = size / 10;
      const gap = cell * 0.14;
      const left = cx - size / 2;
      if (counts.every((c) => c === 0)) {
        // Nothing to share out: the empty grid, as a donut's empty ring
        const upper = cy - size / 2;
        for (let n = 0; n < CELLS; n++) {
          group.push(
            sketch.rectangle(
              `cell-${s}-${n}`,
              left + (n % 10) * cell + gap / 2,
              upper + Math.floor(n / 10) * cell + gap / 2,
              cell - gap,
              cell - gap,
              {
                stroke: "ink",
                strokeWidth: 0.5,
                roughness: chart.roughness * 0.4,
              }
            )
          );
        }
      }
      const upper = cy - size / 2;
      let n = 0;
      counts.forEach((count, part) => {
        for (let k = 0; k < count; k++, n++) {
          const x = left + (n % 10) * cell + gap / 2;
          const y = upper + Math.floor(n / 10) * cell + gap / 2;
          const w = cell - gap;
          group.push(
            sketch.rectangle(`cell-${s}-${n}`, x, y, w, w, {
              fill: pickedInk(chart.rows[part].color, part),
              fillStyle: "solid",
              roughness: chart.roughness * 0.4,
              stroke: "ink",
              strokeWidth: 0.75,
            })
          );
          const corners: [number, number][] = [
            [x, y],
            [x + w, y],
            [x + w, y + w],
            [x, y + w],
          ];
          outlines[part].push(path(corners));
          corners.forEach(([px, py]) => grow(part, px, py));
        }
      });
    } else {
      // A negative part is nothing, as in the waffle's cellCounts
      const total = values.reduce<number>((a, v) => a + Math.max(0, v ?? 0), 0);
      // Room for the share labels around the ring, inside its own column,
      // so they meet neither the next donut nor the drawing's edge; when
      // that would leave too small a ring, the labels go instead
      const labelRoom = sizes.tick * 2.8;
      const fits = Math.min(
        columnWidth / 2 - labelRoom,
        (bottom - top) / 2 - sizes.tick * 1.6
      );
      const labelled = fits >= (size / 2) * 0.45;
      const outer = labelled
        ? Math.min((size / 2) * 0.78, fits)
        : (size / 2) * 0.9;
      const inner = outer * 0.55;
      if (total <= 0) {
        // Nothing to divide: just the empty ring
        group.push(
          sketch.circle(`ring-${s}-out`, cx, cy, outer * 2, {
            stroke: "ink",
            strokeWidth: 1.5,
            roughness: chart.roughness * 0.6,
          }),
          sketch.circle(`ring-${s}-in`, cx, cy, inner * 2, {
            stroke: "ink",
            strokeWidth: 1.5,
            roughness: chart.roughness * 0.6,
          })
        );
      }
      // Clockwise from twelve o'clock
      let start = -Math.PI / 2;
      values.forEach((value, part) => {
        if (value === null || value <= 0 || total <= 0) return;
        const angle = (value / total) * Math.PI * 2;
        const steps = Math.max(2, Math.ceil(angle / (Math.PI / 36)));
        const arc = (radius: number, from: number, to: number) =>
          Array.from({ length: steps + 1 }, (_, i): [number, number] => {
            const t = from + ((to - from) * i) / steps;
            return [cx + radius * Math.cos(t), cy + radius * Math.sin(t)];
          });
        // Out along the rim, back along the hole: an annular slice
        const points = [
          ...arc(outer, start, start + angle),
          ...arc(inner, start + angle, start),
        ];
        group.push(
          sketch.polygon(`slice-${s}-${part}`, points, {
            fill: pickedInk(chart.rows[part].color, part),
            fillStyle: chart.fill,
            roughness: chart.roughness * 0.7,
            stroke: "ink",
            strokeWidth: 1.5,
            hachureAngle: o.hachureAngle(part),
          })
        );
        outlines[part].push(path(points));
        points.forEach(([px, py]) => grow(part, px, py));

        // Its share, outside the rim, when there's room to read it
        const share = value / total;
        if (labelled && share >= 0.03) {
          const mid = start + angle / 2;
          const r = outer + sizes.tick * 0.9;
          const cos = Math.cos(mid);
          group.push(
            text(
              "tick",
              {
                x: cx + r * cos,
                y: cy + r * Math.sin(mid) + sizes.tick * 0.35,
                "text-anchor":
                  cos > 0.2 ? "start" : cos < -0.2 ? "end" : "middle",
              },
              `${Math.round(share * 100)}%`
            )
          );
        }
        start += angle;
      });
    }

    out.push(el("g", { class: "sk-slice" }, group));
    if (wholes > 1) {
      out.push(
        text(
          "category",
          { x: cx, y: o.height - 8, "text-anchor": "middle" },
          name
        )
      );
    }
  });

  const slots = chart.rows.map((row, part) => {
    const b = boxes[part];
    const empty = !Number.isFinite(b.x0);
    return {
      label: row.label,
      x: empty ? 0 : b.x0,
      width: empty ? 0 : b.x1 - b.x0,
      top: empty ? 0 : b.y0,
      bottom: empty ? 0 : b.y1,
      d: outlines[part].join(""),
    };
  });
  return { slots };
}
