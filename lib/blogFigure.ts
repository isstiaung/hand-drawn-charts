import { slugify } from "./slug";
import type { ChartSnapshot } from "./types";

/**
 * A chart as a `sketch` figure definition for an Astro blog's figure
 * pipeline (isstiaung.me's src/data/figures/<name>.json): the blog draws it
 * at build time in its own colours and fonts.
 */
export interface BlogFigure {
  type: "sketch";
  chart: ChartSnapshot["chartType"];
  title: string;
  xLabel: string;
  yLabel: string;
  series: string[];
  rows: { label: string; values: number[] }[];
  roughness: number;
  fill: ChartSnapshot["fillStyle"];
  seed: number;
}

export function toBlogFigure(chart: ChartSnapshot): BlogFigure {
  return {
    type: "sketch",
    chart: chart.chartType,
    title: chart.title,
    xLabel: chart.xLabel,
    yLabel: chart.yLabel,
    series: chart.seriesNames,
    rows: chart.rows.map(({ label, values }) => ({ label, values })),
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
