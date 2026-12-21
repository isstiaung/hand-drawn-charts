import { scalePoint } from "d3-scale";
import { drawAxes } from "../axes";
import { pickedInk } from "../paint";
import { present } from "../scales";
import type { ChartRenderer, RenderContext } from "./types";
import type { SvgElement } from "../tree";

export const line: ChartRenderer = {
  yValues: (chart) => chart.rows.flatMap((r) => present(r.values)),
  zeroBaseline: false,

  draw(ctx) {
    const { sketch, out, plot, chart, yScale } = ctx;

    const indices = chart.rows.map((_, i) => String(i));
    const xScale = scalePoint()
      .domain(indices)
      .range([plot.left, plot.left + plot.width])
      .padding(0.5);

    const xCenters = indices.map((i) => xScale(i) ?? 0);
    drawAxes(ctx, xCenters);

    chart.series.forEach((_, seriesIdx) => {
      const ink = pickedInk(chart.colors[seriesIdx], seriesIdx);
      // A gap breaks the line; it picks up again at the next value
      const runs: [number, number][][] = [[]];
      const points: ([number, number] | null)[] = chart.rows.map((row, i) => {
        const value = row.values[seriesIdx];
        if (value === null) {
          if (runs[runs.length - 1].length > 0) runs.push([]);
          return null;
        }
        const point: [number, number] = [xCenters[i], yScale(value)];
        runs[runs.length - 1].push(point);
        return point;
      });

      if (chart.version >= 3) {
        out.push(...handLine(ctx, seriesIdx, runs, points));
        return;
      }

      runs.forEach((run, k) => {
        if (run.length < 2) return;
        out.push(
          // The first run keeps the key a whole line always had
          sketch.linearPath(
            k === 0 ? `line-${seriesIdx}` : `line-${seriesIdx}-${k}`,
            run,
            {
              stroke: ink,
              strokeWidth: 2.5,
              roughness: chart.roughness * 0.8,
            }
          )
        );
      });

      points.forEach((point, rowIdx) => {
        if (!point) return;
        const [x, y] = point;
        out.push(
          sketch.circle(`point-${seriesIdx}-${rowIdx}`, x, y, 10, {
            fill: ink,
            fillStyle: "solid",
            stroke: ink,
            strokeWidth: 1,
            roughness: chart.roughness * 0.3,
          })
        );
      });
    });

    return xCenters;
  },
};

/** A line's pieces are at most this long, so each keeps its own wobble */
const PIECE = 45;

/**
 * Version 3's line, drawn as a hand would: each stretch from point to point
 * is its own stroke, gone over twice, wavering a little along its length
 * (roughjs steadies long strokes, which made lines look ruled), and each
 * point is a scribbled dot. Roughness 0 still draws it clean.
 */
function handLine(
  ctx: RenderContext,
  series: number,
  runs: [number, number][][],
  points: ([number, number] | null)[]
): SvgElement[] {
  const { sketch, chart } = ctx;
  const ink = pickedInk(chart.colors[series], series);
  const wobble = chart.roughness / 1.5;
  const out: SvgElement[] = [];
  runs.forEach((run, k) => {
    for (let i = 1; i < run.length; i++) {
      const [x0, y0] = run[i - 1];
      const [x1, y1] = run[i];
      const length = Math.hypot(x1 - x0, y1 - y0);
      const key = `line-${series}-${k}-${i}`;
      const random = sketch.random(key);
      // Across the stroke, to waver from it
      const nx = length ? -(y1 - y0) / length : 0;
      const ny = length ? (x1 - x0) / length : 0;
      const pieces = Math.max(2, Math.round(length / PIECE));
      const amplitude = (pieces > 2 ? 2 : 1.2) * wobble;
      const through: [number, number][] = [[x0, y0]];
      for (let j = 1; j < pieces; j++) {
        const t = j / pieces;
        const off = (random() * 2 - 1) * amplitude;
        through.push([
          x0 + (x1 - x0) * t + nx * off,
          y0 + (y1 - y0) * t + ny * off,
        ]);
      }
      through.push([x1, y1]);
      out.push(
        sketch.curve(key, through, {
          stroke: ink,
          strokeWidth: 2.2,
          roughness: chart.roughness * 1.3,
        })
      );
    }
  });
  points.forEach((point, row) => {
    if (!point) return;
    out.push(
      sketch.circle(`point-${series}-${row}`, point[0], point[1], 11, {
        fill: ink,
        fillStyle: "hachure",
        hachureGap: 2,
        fillWeight: 1.6,
        hachureAngle: ctx.hachureAngle(series),
        stroke: ink,
        strokeWidth: 1.4,
        roughness: chart.roughness * 0.7,
      })
    );
  });
  return out;
}
