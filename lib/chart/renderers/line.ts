import { scalePoint } from "d3-scale";
import { drawAxes } from "../axes";
import { seriesInk } from "../paint";
import { present } from "../scales";
import type { ChartRenderer } from "./types";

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
      const ink = seriesInk(seriesIdx);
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
