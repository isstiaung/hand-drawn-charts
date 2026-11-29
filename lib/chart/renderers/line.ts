import { scalePoint } from "d3-scale";
import { drawAxes } from "../axes";
import { seriesInk } from "../paint";
import type { ChartRenderer } from "./types";

export const line: ChartRenderer = {
  yValues: (chart) => chart.rows.flatMap((r) => r.values),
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
      const points: [number, number][] = chart.rows.map((row, i) => [
        xCenters[i],
        yScale(row.values[seriesIdx] ?? 0),
      ]);

      if (points.length > 1) {
        out.push(
          sketch.linearPath(`line-${seriesIdx}`, points, {
            stroke: ink,
            strokeWidth: 2.5,
            roughness: chart.roughness * 0.8,
          })
        );
      }

      points.forEach(([x, y], rowIdx) => {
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
