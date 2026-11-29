"use client";

import { useEffect, useRef, memo } from "react";
import { renderTree, type RenderedTree } from "@/lib/chart";
import { LEGEND_HEIGHT } from "@/lib/chart/legend";
import { el } from "@/lib/chart/tree";
import { CHAR_WIDTH, FONT_FAMILY } from "./shared/config";
import { addRowTargets } from "./shared/rowTargets";
import { measureTextWidths, toDom } from "./shared/svg";
import type { TooltipEvent } from "@/lib/machines/tooltip";
import type { ChartType, DataRow, FillStyle } from "@/lib/types";

const chartTypeNames: Record<ChartType, string> = {
  "grouped-bar": "Grouped bar chart",
  "stacked-bar": "Stacked bar chart",
  line: "Line chart",
};

interface Props {
  chartType: ChartType;
  width: number;
  height: number;
  rows: DataRow[];
  seriesNames: string[];
  title: string;
  xLabel: string;
  yLabel: string;
  roughness: number;
  fillStyle: FillStyle;
  seed: number;
  /** Text is measured for layout, so redraw once the chart font arrives */
  fontLoaded: boolean;
  onTooltip: (event: TooltipEvent) => void;
}

function RoughChart({
  chartType,
  width,
  height,
  rows,
  seriesNames,
  title,
  xLabel,
  yLabel,
  roughness,
  fillStyle,
  seed,
  fontLoaded,
  onTooltip,
}: Props) {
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
    if (rows.length === 0 || seriesNames.length === 0) return;

    // The same renderer the blog uses (lib/chart), in the editor's palette,
    // measuring text with the real font
    let rendered: RenderedTree;
    try {
      rendered = renderTree(
        {
          chart: chartType,
          title,
          xLabel,
          yLabel,
          series: seriesNames,
          rows,
          roughness,
          fill: fillStyle,
          seed,
        },
        {
          width,
          height,
          palette: "app",
          charWidth: CHAR_WIDTH,
          measureText: (texts, size) =>
            measureTextWidths(svg, texts, FONT_FAMILY, size),
        }
      );
    } catch (err) {
      // Too small a container to plot in draws nothing
      if (!(err instanceof RangeError)) console.error("Chart:", err);
      return;
    }

    // Visual layer; screen readers get the row targets added below instead
    svg.appendChild(toDom(el("g", { "aria-hidden": "true" }, rendered.nodes)));
    addRowTargets({
      svg,
      slots: rendered.slots,
      rows,
      seriesNames,
      onTooltip,
    });

    // The legend wraps to multiple rows, so the height is only known now
    svg.setAttribute("height", String(rendered.height));
    svg.dataset.state = fontLoaded ? "ready" : "draft";
  }, [
    chartType,
    width,
    height,
    rows,
    seriesNames,
    title,
    xLabel,
    yLabel,
    roughness,
    fillStyle,
    seed,
    fontLoaded,
    onTooltip,
  ]);

  return (
    <svg
      ref={svgRef}
      width={width}
      height={height + LEGEND_HEIGHT}
      role="group"
      data-machine="chart"
      aria-label={`${chartTypeNames[chartType]}${title ? `: ${title}` : ""}`}
    />
  );
}

export default memo(RoughChart);
