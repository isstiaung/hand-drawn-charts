import { scaleBand } from "d3-scale";
import { drawAxes } from "../axes";
import { markInk } from "../paint";
import { present } from "../scales";
import type { ChartRenderer } from "./types";

export const groupedBar: ChartRenderer = {
  yValues: (chart) => chart.rows.flatMap((r) => present(r.values)),
  zeroBaseline: true,

  draw(ctx) {
    const { sketch, out, plot, chart, yScale } = ctx;

    // Index-based domain so duplicate row labels each get their own band
    const indices = chart.rows.map((_, i) => String(i));
    const xScale = scaleBand()
      .domain(indices)
      .range([plot.left, plot.left + plot.width])
      .padding(0.3);
    const xSub = scaleBand()
      .domain(chart.series.map((_, i) => String(i)))
      .range([0, xScale.bandwidth()])
      .padding(0.05);

    const xCenters = indices.map(
      (i) => (xScale(i) ?? 0) + xScale.bandwidth() / 2
    );
    drawAxes(ctx, xCenters);

    const y0 = yScale(0);
    chart.rows.forEach((row, rowIdx) => {
      const x0 = xScale(String(rowIdx));
      if (x0 === undefined) return;

      row.values.forEach((value, seriesIdx) => {
        if (value === null) return;
        const barHeight = Math.abs(yScale(value) - y0);
        if (barHeight <= 0) return;

        out.push(
          sketch.rectangle(
            `bar-${rowIdx}-${seriesIdx}`,
            x0 + (xSub(String(seriesIdx)) ?? 0),
            Math.min(yScale(value), y0),
            xSub.bandwidth(),
            barHeight,
            {
              fill: markInk(chart, rowIdx, seriesIdx),
              fillStyle: chart.fill,
              roughness: chart.roughness,
              stroke: "ink",
              strokeWidth: 1.5,
              hachureAngle: ctx.hachureAngle(seriesIdx),
            }
          )
        );
      });
    });

    return xCenters;
  },
};
