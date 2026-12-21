import { toBlogFigure } from "@/lib/blogFigure";
import { renderTree, type RenderedTree } from "@/lib/chart";
import { CHART_FONT_INFO, fontStack } from "@/lib/fonts";
import type { ChartSnapshot } from "@/lib/types";
import { measureTextWidths } from "./svg";

/**
 * Draws the chart as the editor does: the same definition Copy for blog
 * writes, in the editor's palette, measuring text with the real font in
 * `svg` (which must be in the document). Throws a RangeError when it's too
 * small to plot in.
 */
export function drawChart(
  svg: SVGSVGElement,
  chart: ChartSnapshot,
  width: number,
  height: number
): RenderedTree {
  const family = fontStack(chart.font);
  return renderTree(toBlogFigure(chart), {
    width,
    height,
    palette: "app",
    fontFamily: family,
    charWidth: CHART_FONT_INFO[chart.font].charWidth,
    measureText: (texts, size) => measureTextWidths(svg, texts, family, size),
  });
}
