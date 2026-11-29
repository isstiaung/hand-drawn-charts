import type { ScaleContinuousNumeric } from "d3-scale";
import type { Chart } from "../def";
import type { Sketch } from "../sketch";
import type { FontSizes, MakeText } from "../text";
import type { SvgElement } from "../tree";

/** The plot area, in absolute svg coordinates */
export interface Plot {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Spacing derived from the font sizes (see layoutFor in render.ts) */
export interface Spacing {
  /** Below the x axis to a category label's baseline */
  categoryGap: number;
  categoryGapRotated: number;
  /** Between a y tick label and the y axis */
  tickGap: number;
  /** Baseline nudge that centres a tick label on its tick */
  tickDy: number;
}

export interface RenderContext {
  sketch: Sketch;
  /** Drawing order is appending order */
  out: SvgElement[];
  plot: Plot;
  chart: Chart;
  /** Maps a data value to an absolute svg y (linear, or log for lines) */
  yScale: ScaleContinuousNumeric<number, number>;
  yTicks: number[];
  formatTick: (value: number) => string;
  /** Precomputed so the plot area reserves space for it */
  rotateXLabels: boolean;
  text: MakeText;
  sizes: FontSizes;
  spacing: Spacing;
  /** Writes a number into a string attribute at the output's precision */
  num: (value: number) => string;
  /** Series that share a colour get their hatching turned (paint.ts) */
  hachureAngle: (series: number) => number;
}

export interface ChartRenderer {
  /** Values the y axis must cover */
  yValues: (chart: Chart) => number[];
  /** Bars need a zero baseline; lines fit the data's own range */
  zeroBaseline: boolean;
  /** Draws axes and marks; returns the x center of each row */
  draw: (ctx: RenderContext) => number[];
}
