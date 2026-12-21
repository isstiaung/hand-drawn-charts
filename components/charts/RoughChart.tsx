"use client";

import { useEffect, useRef, memo } from "react";
import type { RenderedTree } from "@/lib/chart";
import { LEGEND_HEIGHT } from "@/lib/chart/legend";
import { el } from "@/lib/chart/tree";
import { isHorizontal } from "@/lib/snapshot";
import { drawChart } from "./shared/draw";
import { addRowTargets } from "./shared/rowTargets";
import { toDom } from "./shared/svg";
import type { TooltipEvent } from "@/lib/machines/tooltip";
import type { ChartSnapshot, ChartType } from "@/lib/types";

const chartTypeNames: Record<ChartType, string> = {
  "grouped-bar": "Grouped bar chart",
  "stacked-bar": "Stacked bar chart",
  line: "Line chart",
  donut: "Donut chart",
  waffle: "Waffle chart",
  timeline: "Timeline",
};

interface Props {
  chart: ChartSnapshot;
  width: number;
  height: number;
  /** Text is measured for layout, so redraw once the chart font arrives */
  fontLoaded: boolean;
  onTooltip: (event: TooltipEvent) => void;
}

function RoughChart({ chart, width, height, fontLoaded, onTooltip }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || width <= 0) return;

    // The hover targets are being replaced, and they can't fire their own
    // pointerleave once removed
    onTooltip({ type: "DISMISS" });
    svg.replaceChildren();
    // Agents and tests wait for "ready": drawn, with the real font measured
    svg.dataset.state = "empty";
    if (chart.rows.length === 0 || chart.seriesNames.length === 0) return;

    let rendered: RenderedTree;
    try {
      rendered = drawChart(svg, chart, width, height);
    } catch (err) {
      // Too small a container to plot in draws nothing
      if (!(err instanceof RangeError)) console.error("Chart:", err);
      return;
    }

    // Visual layer; screen readers get the row targets added below instead
    svg.appendChild(toDom(el("g", { "aria-hidden": "true" }, rendered.nodes)));
    addRowTargets({ svg, slots: rendered.slots, chart, onTooltip });

    // The legend wraps to multiple rows, so the height is only known now
    svg.setAttribute("height", String(rendered.height));
    svg.dataset.state = fontLoaded ? "ready" : "draft";
  }, [chart, width, height, fontLoaded, onTooltip]);

  const name = chartTypeNames[chart.chartType];
  return (
    <svg
      ref={svgRef}
      width={width}
      height={height + LEGEND_HEIGHT}
      role="group"
      data-machine="chart"
      aria-label={`${
        isHorizontal(chart) ? `Horizontal ${name.toLowerCase()}` : name
      }${chart.title ? `: ${chart.title}` : ""}`}
    />
  );
}

export default memo(RoughChart);
