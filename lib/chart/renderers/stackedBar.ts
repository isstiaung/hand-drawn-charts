import { scaleBand } from "d3-scale";
import { drawAxes } from "../axes";
import { markInk } from "../paint";
import { stackSegments, stackTotals } from "../scales";
import type { ChartRenderer } from "./types";

export const stackedBar: ChartRenderer = {
  // The axis spans the stacked extremes (positive and negative totals per row)
  yValues: (chart) => chart.rows.flatMap((r) => stackTotals(r.values)),
  zeroBaseline: true,

  draw(ctx) {
    const { sketch, out, plot, chart, yScale } = ctx;

    const indices = chart.rows.map((_, i) => String(i));
    const xScale = scaleBand()
      .domain(indices)
      .range([plot.left, plot.left + plot.width])
      .padding(0.3);

    const xCenters = indices.map(
      (i) => (xScale(i) ?? 0) + xScale.bandwidth() / 2
    );
    drawAxes(ctx, xCenters);

    chart.rows.forEach((row, rowIdx) => {
      const barX = xScale(String(rowIdx));
      if (barX === undefined) return;

      stackSegments(row.values).forEach((segment, seriesIdx) => {
        const barHeight = Math.abs(yScale(segment.start) - yScale(segment.end));
        if (barHeight <= 0) return;

        out.push(
          sketch.rectangle(
            `segment-${rowIdx}-${seriesIdx}`,
            barX,
            yScale(segment.end),
            xScale.bandwidth(),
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
