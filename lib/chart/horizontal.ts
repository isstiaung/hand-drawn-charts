import { scaleBand, type ScaleContinuousNumeric } from "d3-scale";
import type { Chart } from "./def";
import { markInk } from "./paint";
import type { Plot, Spacing } from "./renderers/types";
import { stackSegments } from "./scales";
import type { Sketch } from "./sketch";
import type { FontSizes, MakeText } from "./text";
import { drawTarget } from "./target";
import type { SvgElement } from "./tree";

/** The margins layoutFor (render.ts) gives, with its bands swapped for bars on their side */
export interface HorizontalLayout {
  spacing: Spacing;
  top: number;
  bottom: number;
  right: number;
  /** Room left of the row labels for the rotated row axis title */
  yTitleSpace: number;
  yTitleBaseline: number;
  xTitleLift: number;
}

interface HorizontalOptions {
  chart: Chart;
  width: number;
  height: number;
  layout: HorizontalLayout;
  sizes: FontSizes;
  sketch: Sketch;
  text: MakeText;
  out: SvgElement[];
  valueScale: ScaleContinuousNumeric<number, number>;
  ticks: number[];
  formatTick: (value: number) => string;
  measure: (texts: string[], size: number) => number[];
  hachureAngle: (series: number) => number;
}

/** Row labels may take up to this share of the width; longer ones are cut */
const MAX_LABEL_SHARE = 0.4;

/** Row names get no smaller than this; closer rows than it fits are thinned */
const MIN_ROW_LABEL = 8;

/**
 * The size row names are written at (version 3): the category size, or
 * smaller where rows are closer than a line of it, so every row is named
 */
export function rowLabelSize(size: number, step: number): number {
  const fits = Math.floor((step / 1.2) * 2) / 2;
  return Math.min(size, Math.max(MIN_ROW_LABEL, fits));
}

/**
 * A text's letters: by grapheme where the platform can, so no emoji (even
 * a family or a flag, several code points) is cut in half; else by code point
 */
export function graphemes(text: string): string[] {
  return typeof Intl !== "undefined" && "Segmenter" in Intl
    ? Array.from(new Intl.Segmenter().segment(text), (g) => g.segment)
    : Array.from(text);
}

/** Cuts labels wider than `maxWidth` down to about that, ending in "…" */
export function fitLabels(
  labels: string[],
  widths: number[],
  maxWidth: number
): { labels: string[]; width: number } {
  let widest = 0;
  const fitted = labels.map((label, i) => {
    const w = widths[i];
    if (w <= maxWidth) {
      widest = Math.max(widest, w);
      return label;
    }
    const chars = graphemes(label);
    const keep = Math.max(1, Math.floor((chars.length * maxWidth) / w) - 1);
    widest = maxWidth;
    return `${chars.slice(0, keep).join("")}…`;
  });
  return { labels: fitted, width: widest };
}

/**
 * Bar charts on their side: one band per row down the left, labelled in
 * full (long labels read better sideways), values along the bottom.
 * Returns each row's band as its slot, and the axis titles: the rows' title
 * (xLabel) rotated at the left, the values' (yLabel) along the bottom.
 */
export function drawHorizontal(o: HorizontalOptions): {
  plot: Plot;
  slots: {
    label: string;
    x: number;
    width: number;
    top: number;
    bottom: number;
  }[];
  axisTitles: SvgElement[];
  /** Each row's centre, down the left */
  centers: number[];
} {
  const { chart, width, height, layout: L, sizes, sketch, text, out } = o;
  const { valueScale, ticks, formatTick } = o;

  // A labelled target writes its label above the plot: without a title
  // band there, make room for it
  const targetLabel = chart.target?.label ? sizes.annotation + 10 : 0;
  const top = Math.max(L.top, targetLabel);
  // Version 3 names every row, in smaller letters where rows are close
  const rowSize =
    chart.version >= 3
      ? rowLabelSize(
          sizes.category,
          (height - top - L.bottom) / (chart.rows.length + 0.3)
        )
      : sizes.category;
  const fitted = fitLabels(
    chart.rows.map((r) => r.label),
    o.measure(
      chart.rows.map((r) => r.label),
      rowSize
    ),
    width * MAX_LABEL_SHARE
  );
  const left = Math.ceil(L.yTitleSpace + fitted.width + L.spacing.tickGap);
  // The last value label is centred on the right end of the axis
  const tickLabels = ticks.map(formatTick);
  const lastLabel = o.measure(tickLabels.slice(-1), sizes.tick)[0] ?? 0;
  const right = Math.max(L.right, Math.ceil(lastLabel / 2 + 2));
  const plot: Plot = {
    left,
    top,
    width: width - left - right,
    height: height - top - L.bottom,
  };
  // Written so NaN fails too
  if (!(plot.width > 0 && plot.height > 0)) {
    throw new RangeError(`Chart: ${width} × ${height} leaves no room to plot`);
  }
  valueScale.range([plot.left, plot.left + plot.width]);
  const bottom = plot.top + plot.height;
  const end = plot.left + plot.width;

  // Index-based domain so duplicate row labels each get their own band
  const indices = chart.rows.map((_, i) => String(i));
  const band = scaleBand()
    .domain(indices)
    .range([plot.top, bottom])
    .padding(0.3);

  out.push(
    sketch.line("x-axis", plot.left, bottom, end, bottom, {
      roughness: 0.8,
      stroke: "ink",
      strokeWidth: 1.5,
    }),
    sketch.line("y-axis", plot.left, plot.top, plot.left, bottom, {
      roughness: 0.8,
      stroke: "ink",
      strokeWidth: 1.5,
    })
  );

  // Zero line when the data dips below zero
  const [lo, hi] = valueScale.domain();
  const zeroX = valueScale(0);
  if (lo < 0 && hi >= 0 && Math.abs(zeroX - plot.left) > 1) {
    out.push(
      sketch.line("zero-line", zeroX, plot.top, zeroX, bottom, {
        roughness: 0.8,
        stroke: "zero",
        strokeWidth: 1,
      })
    );
  }

  // Row labels and ticks down the left; rows closer than a line of text
  // would overlap, so then only every few rows gets a label
  const centers = indices.map((i) => (band(i) ?? 0) + band.bandwidth() / 2);
  const labelEvery = Math.max(
    1,
    Math.ceil((rowSize * 1.2) / Math.max(band.step(), 1e-9))
  );
  centers.forEach((y, i) => {
    const tick = sketch.line(`y-tick-${i}`, plot.left - 5, y, plot.left, y, {
      roughness: 0.5,
      stroke: "ink",
      strokeWidth: 1,
    });
    if (i % labelEvery !== 0) {
      out.push(tick);
      return;
    }
    out.push(
      text(
        "category",
        {
          x: plot.left - L.spacing.tickGap,
          y: y + Math.round(rowSize * 0.3),
          "text-anchor": "end",
        },
        fitted.labels[i],
        rowSize === sizes.category ? {} : { "font-size": rowSize }
      ),
      tick
    );
  });

  // Value labels along the bottom, with upright grid lines
  ticks.forEach((tick, i) => {
    const x = valueScale(tick);
    out.push(
      text(
        "tick",
        { x, y: bottom + L.spacing.categoryGap, "text-anchor": "middle" },
        tickLabels[i]
      ),
      sketch.line(`grid-${tick}`, x, plot.top, x, bottom, {
        roughness: 0.5,
        stroke: "grid",
        strokeWidth: 0.5,
      })
    );
  });

  // Behind the bars, like the grid
  drawTarget({
    chart,
    sketch,
    text,
    out,
    plot,
    valueScale,
    centers,
    horizontal: true,
    fontSize: sizes.annotation,
    width,
  });

  // roughjs bows and jitters an edge in proportion to its length, which a
  // long, thin bar can't absorb: its outline would wander wider than the bar.
  // So thin bars wobble less, and long ones bow like a 250px edge at most.
  const barOptions = (
    row: number,
    series: number,
    thickness: number,
    length: number
  ) => {
    const roughness = chart.roughness * Math.min(1, thickness / 14);
    return {
      fill: markInk(chart, row, series),
      fillStyle: chart.fill,
      roughness,
      bowing: Math.min(1, 250 / Math.max(length, 1)),
      stroke: "ink" as const,
      strokeWidth: thickness < 8 ? 1 : 1.5,
      hachureAngle: o.hachureAngle(series),
    };
  };

  if (chart.chart === "stacked-bar") {
    chart.rows.forEach((row, r) => {
      const y = band(String(r)) ?? 0;
      stackSegments(row.values).forEach((segment, s) => {
        const x0 = valueScale(segment.start);
        const w = valueScale(segment.end) - x0;
        if (w <= 0) return;
        out.push(
          sketch.rectangle(
            `segment-${r}-${s}`,
            x0,
            y,
            w,
            band.bandwidth(),
            barOptions(r, s, band.bandwidth(), w)
          )
        );
      });
    });
  } else {
    // Series in legend order, top to bottom within each row
    const sub = scaleBand()
      .domain(chart.series.map((_, i) => String(i)))
      .range([0, band.bandwidth()])
      .padding(0.05);
    chart.rows.forEach((row, r) => {
      const y = band(String(r)) ?? 0;
      row.values.forEach((value, s) => {
        if (value === null) return;
        const w = Math.abs(valueScale(value) - zeroX);
        if (w <= 0) return;
        out.push(
          sketch.rectangle(
            `bar-${r}-${s}`,
            Math.min(valueScale(value), zeroX),
            y + (sub(String(s)) ?? 0),
            w,
            sub.bandwidth(),
            barOptions(r, s, sub.bandwidth(), w)
          )
        );
      });
    });
  }

  // Each row's slot is its strip across the plot
  const step = band.step();
  const slots = centers.map((center, i) => {
    const top = Math.max(center - step / 2, plot.top);
    return {
      label: chart.rows[i].label,
      x: plot.left,
      width: plot.width,
      top,
      bottom: Math.min(center + step / 2, bottom),
    };
  });

  const axisTitles: SvgElement[] = [];
  if (chart.yLabel) {
    axisTitles.push(
      text(
        "axisTitle",
        { x: width / 2, y: height - L.xTitleLift, "text-anchor": "middle" },
        chart.yLabel
      )
    );
  }
  if (chart.xLabel) {
    axisTitles.push(
      text(
        "axisTitle",
        {
          transform: "rotate(-90)",
          x: -(height / 2),
          y: L.yTitleBaseline,
          "text-anchor": "middle",
        },
        chart.xLabel
      )
    );
  }

  return { plot, slots, axisTitles, centers };
}
