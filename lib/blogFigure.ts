import { CHART_DEF_VERSION, type ChartDef } from "./chart/def";
import { slugify } from "./slug";
import { chartExtras, isHorizontal } from "./snapshot";
import type { ChartSnapshot } from "./types";

/**
 * A chart as a `sketch` figure definition for an Astro blog's figure
 * pipeline (isstiaung.me's src/data/figures/<name>.json). It's the
 * renderer's own input (lib/chart/def.ts): the blog draws it at build time
 * with lib-dist/render-chart.mjs, in its own colours and fonts.
 */
export type BlogFigure = ChartDef & {
  /**
   * The version the editor draws with, so the blog lays the figure out the
   * same; a renderer too old for it refuses it rather than misdrawing it
   */
  v: typeof CHART_DEF_VERSION;
  type: "sketch";
  title: string;
  xLabel: string;
  yLabel: string;
  roughness: number;
  fill: ChartSnapshot["fillStyle"];
  seed: number;
};

export function toBlogFigure(chart: ChartSnapshot): BlogFigure {
  return {
    v: CHART_DEF_VERSION,
    type: "sketch",
    chart: chart.chartType,
    // Written only when it applies, so upright charts read as before
    ...(isHorizontal(chart) ? { horizontal: true } : {}),
    title: chart.title,
    xLabel: chart.xLabel,
    yLabel: chart.yLabel,
    series: chart.seriesNames,
    rows: chart.rows.map(({ label, values }) => ({ label, values })),
    // Only what the chart uses, so a plain chart reads as before
    ...chartExtras(chart),
    roughness: chart.roughness,
    fill: chart.fillStyle,
    seed: chart.seed,
  };
}

/** The data file's name, which the post's fence refers to. */
export function blogFigureName(chart: ChartSnapshot): string {
  return slugify(chart.title) || "chart";
}

export function blogFigureJson(chart: ChartSnapshot): string {
  return `${JSON.stringify(toBlogFigure(chart), null, 2)}\n`;
}

export function blogFigureFence(name: string): string {
  return `\`\`\`fig\n${name}\n\`\`\``;
}
