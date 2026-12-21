import { scaleLinear, scaleLog, type ScaleContinuousNumeric } from "d3-scale";
import {
  isPartChart,
  type ChartType,
  type FillStyle,
  type PartChartType,
} from "../types";
import { shownLabel, xLabelLayout } from "./axes";
import { readChartDef, type Chart } from "./def";
import { axisEnds, unitOnce, type AxisEnds } from "./ends";
import {
  logTickFormatter,
  placeUnit,
  tickFormatter,
  type Unit,
} from "./format";
import { drawHorizontal, fitLabels } from "./horizontal";
import { drawLegend } from "./legend";
import {
  APP_FONT_FAMILY,
  pickedInk,
  seriesColors,
  type Ink,
  type Palette,
} from "./paint";
import { groupedBar } from "./renderers/groupedBar";
import { line } from "./renderers/line";
import { stackedBar } from "./renderers/stackedBar";
import type { ChartRenderer, Plot, Spacing } from "./renderers/types";
import { fittedDomain, paddedDomain, runningTotals, tickable } from "./scales";
import { drawNotes, HALO } from "./notes";
import { drawParts } from "./parts";
import { drawTimeline } from "./timeline";
import { Sketch } from "./sketch";
import { drawTargetLabel, targetValues } from "./target";
import { APP_FONT_SIZES, textMaker, type FontSizes } from "./text";
import { formatNumber, toMarkup, type SvgElement } from "./tree";

const renderers: Record<
  Exclude<ChartType, PartChartType | "timeline">,
  ChartRenderer
> = {
  "grouped-bar": groupedBar,
  "stacked-bar": stackedBar,
  line,
};

const Y_TICK_COUNT = 5;

export interface RenderOptions {
  /** Size of the drawing in svg units (default 480 × 280) */
  width?: number;
  height?: number;
  /** "app" (default): literal colours and a font; "classes": currentColor + classes for the page's CSS (paint.ts) */
  palette?: Palette;
  /** The font under "app" (default "Shantell Sans, cursive"); "classes" leaves fonts to the page */
  fontFamily?: string;
  /** Draw the title inside the chart (default true) */
  title?: boolean;
  /** Draw the series key below the chart (default true); it adds to the height */
  legend?: boolean;
  /** Text is measured as characters × font size × charWidth (default 0.6, IBM Plex Mono) */
  charWidth?: number;
  /** Font sizes the page will set; layout spacing scales with them (default: the editor's) */
  fontSize?: Partial<FontSizes>;
  /** Decimals in numbers written out (renderChart default 2; renderTree: full) */
  precision?: number;
  /** Measures real text instead of estimating; the editor passes the DOM's */
  measureText?: (texts: string[], fontSize: number) => number[];
}

/** One row's column, for laying focusable hover targets over the chart */
export interface Slot {
  label: string;
  x: number;
  width: number;
  top: number;
  bottom: number;
  /** A part's outline (donut and waffle), where a box would overlap others */
  d?: string;
}

export interface RenderedTree {
  width: number;
  height: number;
  nodes: SvgElement[];
  slots: Slot[];
}

export interface RenderResult {
  width: number;
  height: number;
  /** The inner markup only: the caller adds the <svg> with its viewBox */
  body: string;
  slots: Slot[];
}

/**
 * Spacing that scales with the font sizes. At the editor's sizes these are
 * exactly the numbers it always used: a 60px top with a title, a 60px
 * bottom, a 70px minimum left, ticks 10px off the axis.
 */
function layoutFor(
  sizes: FontSizes,
  bands: { title: boolean; xTitle: boolean; yTitle: boolean }
) {
  const categoryGap = sizes.category + 11;
  const spacing: Spacing = {
    categoryGap,
    categoryGapRotated: sizes.category + 6,
    tickGap: Math.round((sizes.tick * 10) / 14),
    tickDy: Math.round(sizes.tick * 0.3),
  };
  return {
    spacing,
    // A band is only kept for text that's there
    top: bands.title ? sizes.title * 3 : sizes.tick,
    bottom:
      categoryGap +
      (bands.xTitle
        ? Math.round((sizes.axisTitle * 35) / 16)
        : Math.round(sizes.category * 0.6)),
    right: Math.round((sizes.tick * 30) / 14),
    minLeft: bands.yTitle ? sizes.tick * 5 : 0,
    /** Room left of the tick labels for the rotated y axis title */
    yTitleSpace: bands.yTitle ? sizes.axisTitle * 2 : 4,
    yTitleBaseline: Math.round(sizes.axisTitle * 1.25),
    xTitleLift: Math.round((sizes.axisTitle * 10) / 16),
    titleBaseline: sizes.title * 1.5,
  };
}

function readOptions(opts: RenderOptions) {
  const positive = (value: unknown, name: string) => {
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
      throw new RangeError(
        `Chart: ${name} must be a positive number, not ${String(value)}`
      );
    }
    return value;
  };
  const palette = opts.palette ?? "app";
  if (palette !== "app" && palette !== "classes") {
    throw new TypeError(
      `Chart: palette must be "app" or "classes", not ${JSON.stringify(palette)}`
    );
  }
  const fontFamily = opts.fontFamily ?? APP_FONT_FAMILY;
  if (typeof fontFamily !== "string" || fontFamily.trim() === "") {
    throw new TypeError(
      `Chart: fontFamily must be a font-family list, not ${JSON.stringify(fontFamily)}`
    );
  }
  const precision = opts.precision;
  if (
    precision !== undefined &&
    !(Number.isInteger(precision) && precision >= 0 && precision <= 20)
  ) {
    throw new RangeError(
      `Chart: precision must be a whole number from 0 to 20, not ${String(precision)}`
    );
  }
  // An explicit undefined keeps the default rather than erasing it
  const sizes = { ...APP_FONT_SIZES };
  for (const [role, size] of Object.entries(opts.fontSize ?? {})) {
    if (size === undefined) continue;
    if (!(role in sizes)) {
      throw new TypeError(`Chart: fontSize has no "${role}"`);
    }
    sizes[role as keyof FontSizes] = positive(size, `fontSize.${role}`);
  }
  return {
    width: positive(opts.width ?? 480, "width"),
    height: positive(opts.height ?? 280, "height"),
    palette,
    fontFamily,
    charWidth: positive(opts.charWidth ?? 0.6, "charWidth"),
    sizes,
    precision,
  };
}

/** A linear value axis: bars from zero, lines fitted to the data */
function linearAxis(
  values: number[],
  zeroBaseline: boolean,
  unit: Unit,
  version: Chart["version"],
  /** Every value is a whole number (version 3): ticks are too */
  whole = false,
  /** Version 4: the axis's ends, and a word unit on the last tick only */
  v4?: AxisEnds
) {
  const yScale = scaleLinear().domain(
    zeroBaseline
      ? paddedDomain(values)
      : version >= 2
        ? tickable(fittedDomain(values, true))
        : fittedDomain(values, false)
  );
  if (!zeroBaseline) {
    yScale.nice(Y_TICK_COUNT);
  } else if (yScale.domain()[0] < 0) {
    // A bar axis ends at the data's padded reach, which can leave the part
    // below zero without a tick label; round that end out to the next tick.
    // The top stays put, so all-positive charts are unchanged.
    const [lo, hi] = yScale.domain();
    yScale.domain([
      Math.min(lo, yScale.copy().nice(Y_TICK_COUNT).domain()[0]),
      hi,
    ]);
  }
  if (v4) {
    yScale.domain(v4.ends(yScale.domain() as [number, number], zeroBaseline));
  }
  const yTicks = whole ? wholeTicks(yScale) : yScale.ticks(Y_TICK_COUNT);
  return {
    yScale: yScale as ScaleContinuousNumeric<number, number>,
    yTicks,
    formatTick: unitOnce(
      tickFormatter(yScale, Y_TICK_COUNT, unit),
      tickFormatter(yScale, Y_TICK_COUNT, ""),
      v4?.once ? yTicks : null
    ),
  };
}

/** Ticks for counts: no "0.5 books" between whole ones */
export function wholeTicks(scale: {
  ticks: (count: number) => number[];
  domain: () => number[];
}): number[] {
  const ticks = scale.ticks(Y_TICK_COUNT);
  if (ticks.length < 2 || ticks[1] - ticks[0] >= 1) return ticks;
  const [lo, hi] = scale.domain();
  const whole: number[] = [];
  for (let t = Math.ceil(lo); t <= Math.floor(hi); t++) whole.push(t);
  return whole.length >= 2 ? whole : ticks;
}

/**
 * A log value axis, rounded out to whole powers of ten. Ticks fall on the
 * powers of ten, thinned to every second or third when they'd crowd.
 */
function logAxis(
  values: number[],
  unit: Unit,
  version: Chart["version"],
  v4?: AxisEnds
) {
  // No values at all (every one a gap) still gets an axis
  const lo = values.length ? Math.min(...values) : 1;
  const hi = values.length ? Math.max(...values) : 100;
  const yScale = scaleLog()
    .domain(lo === hi ? [lo / 10, hi * 10] : [lo, hi])
    .nice();
  if (v4) {
    yScale.domain(v4.ends(yScale.domain() as [number, number], false));
  }
  // Version 4's given ends needn't be powers of ten: ticks stay inside them
  const [a, b] = yScale
    .domain()
    .map((v, i) =>
      v4
        ? i === 0
          ? Math.ceil(Math.log10(v) - 1e-6)
          : Math.floor(Math.log10(v) + 1e-6)
        : Math.round(Math.log10(v))
    );
  const every = Math.max(1, Math.ceil((b - a) / (Y_TICK_COUNT + 1)));
  const yTicks: number[] = [];
  for (let k = a; k <= b; k += every) yTicks.push(10 ** k);
  return {
    yScale: yScale as ScaleContinuousNumeric<number, number>,
    yTicks,
    formatTick: unitOnce(
      logTickFormatter(unit, version),
      logTickFormatter("", version),
      v4?.once ? yTicks : null
    ),
  };
}

/**
 * Draws a chart definition as a tree of SVG elements, plus a slot per row.
 * Throws an Error for a definition it can't draw (def.ts), a RangeError or
 * TypeError for options it can't use, and a RangeError when the size leaves
 * no room for the plot. It never hands roughjs a NaN or an infinity.
 */
export function renderTree(
  def: unknown,
  opts: RenderOptions = {}
): RenderedTree {
  const read = readChartDef(def);
  // A running total is drawn as the values themselves
  const chart = read.cumulative
    ? { ...read, rows: runningTotals(read.rows) }
    : read;
  const { width, height, palette, fontFamily, charWidth, sizes, precision } =
    readOptions(opts);
  const showTitle = (opts.title ?? true) && chart.title !== "";
  const showLegend = opts.legend ?? true;
  const estimate = (texts: string[], size: number) =>
    texts.map((t) => Array.from(t).length * size * charWidth);
  const measure = (texts: string[], size: number) => {
    const widths = opts.measureText?.(texts, size) ?? estimate(texts, size);
    // A measurer that can't measure (not rendered yet) falls back to the estimate
    return widths.map((w, i) =>
      Number.isFinite(w) ? w : estimate([texts[i]], size)[0]
    );
  };
  // The bottom title band names what runs along the bottom: the rows, or
  // the values when the bars lie on their side
  const L = layoutFor(sizes, {
    title: showTitle,
    xTitle:
      !isPartChart(chart.chart) &&
      (chart.horizontal || chart.chart === "timeline"
        ? chart.yLabel
        : chart.xLabel) !== "",
    yTitle:
      !isPartChart(chart.chart) &&
      (chart.horizontal || chart.chart === "timeline"
        ? chart.xLabel
        : chart.yLabel) !== "",
  });
  const num = (value: number) => formatNumber(value, precision);

  // Version 3 fits long axis titles: smaller, then (at the left) on two
  // lines with a line's more room, then cut
  const part = isPartChart(chart.chart);
  const sideways = chart.horizontal || chart.chart === "timeline";
  const titleFits =
    chart.version >= 3 && !part
      ? {
          bottom: fitTitle(
            sideways ? chart.yLabel : chart.xLabel,
            sizes.axisTitle,
            width - 8,
            measure,
            false
          ),
          left: fitTitle(
            sideways ? chart.xLabel : chart.yLabel,
            sizes.axisTitle,
            height - 8,
            measure,
            true
          ),
        }
      : null;
  const titleGap = Math.round(sizes.axisTitle * 1.15);
  if (titleFits && titleFits.left.lines.length > 1) {
    L.yTitleSpace += titleGap;
    L.minLeft += titleGap;
  }
  const fittedTitles = (): SvgElement[] => {
    if (!titleFits) return [];
    const { bottom, left } = titleFits;
    const sized = (size: number): Record<string, number> =>
      size === sizes.axisTitle ? {} : { "font-size": size };
    return [
      ...bottom.lines.map((line) =>
        text(
          "axisTitle",
          { x: width / 2, y: height - L.xTitleLift, "text-anchor": "middle" },
          line,
          sized(bottom.size)
        )
      ),
      ...left.lines.map((line, i) =>
        text(
          "axisTitle",
          {
            transform: "rotate(-90)",
            x: -(height / 2),
            y: L.yTitleBaseline + i * titleGap,
            "text-anchor": "middle",
          },
          line,
          sized(left.size)
        )
      ),
    ];
  };
  // Version 3 spaces a word unit and puts a currency sign first
  const unit: Unit =
    chart.version >= 3 ? placeUnit(chart.unit, chart.unitBefore) : chart.unit;

  // Series past the palette's colours reuse them, so their hatching turns
  const colors = seriesColors(palette);
  const hachureAngle = (series: number) =>
    -41 + 60 * Math.floor(series / colors);
  const sketch = new Sketch(chart.seed, palette, precision);
  const text = textMaker(palette, sizes, fontFamily);
  const out: SvgElement[] = [];

  // The title, axis titles and legend, after the chart itself
  const finish = (
    slots: Slot[],
    axisTitles: SvgElement[],
    legendLabels: string[],
    legendInks: Ink[],
    legendFill: FillStyle
  ): RenderedTree => {
    if (showTitle) {
      out.push(
        text(
          "title",
          { x: width / 2, y: L.titleBaseline, "text-anchor": "middle" },
          chart.title,
          { "font-weight": "bold" }
        )
      );
    }
    out.push(...(titleFits ? fittedTitles() : axisTitles));

    let fullHeight = height;
    if (showLegend) {
      const legend = drawLegend({
        sketch,
        text,
        labels: legendLabels,
        inks: legendInks,
        labelWidths: measure(legendLabels, sizes.legend),
        x: width / 2,
        y: height + 5,
        maxWidth: width - 20,
        fillStyle: legendFill,
        roughness: chart.roughness,
        hachureAngle,
        num,
      });
      if (legend.node) out.push(legend.node);
      // The legend wraps to as many rows as it needs, below the chart
      fullHeight = height + legend.height + 10;
    }

    return { width, height: fullHeight, nodes: out, slots };
  };

  // A timeline: spans along one axis, named inside; no legend
  if (chart.chart === "timeline") {
    const { slots, axisTitles } = drawTimeline({
      chart,
      unit,
      width,
      height,
      layout: L,
      sizes,
      sketch,
      text,
      out,
      measure,
      hachureAngle,
      halo: palette === "app",
    });
    return finish(slots, axisTitles, [], [], chart.fill);
  }

  // A whole's parts: no axes, and the legend names the parts (rows)
  if (isPartChart(chart.chart)) {
    const { slots } = drawParts({
      chart,
      width,
      height,
      top: L.top,
      sizes,
      sketch,
      text,
      out,
      hachureAngle,
      num,
    });
    return finish(
      slots,
      [],
      chart.rows.map((r) => r.label),
      chart.rows.map((r, i) => pickedInk(r.color, i)),
      chart.chart === "waffle" ? "solid" : chart.fill
    );
  }

  const renderer = renderers[chart.chart];
  // The axis reaches the target too
  const values = [
    ...renderer.yValues(chart),
    ...targetValues(chart),
    ...chart.notes.flatMap((n) => (n.value === null ? [] : [n.value])),
  ];
  const v4 = chart.version >= 4 ? axisEnds(chart, values) : undefined;
  const { yScale, yTicks, formatTick } =
    chart.scale === "log"
      ? logAxis(values, unit, chart.version, v4)
      : linearAxis(
          values,
          renderer.zeroBaseline,
          unit,
          chart.version,
          chart.version >= 3 && renderer.yValues(chart).every(Number.isInteger),
          v4
        );

  const drawVertical = () => {
    // Widen the left margin to fit the y tick labels, so large numbers never
    // run into the y axis title
    const tickLabelWidth = Math.max(
      0,
      ...measure(yTicks.map(formatTick), sizes.tick)
    );
    const labels = chart.rows.map((r) => r.label);
    const categoryCharWidth = charWidth * sizes.category;
    let left = Math.max(
      L.minLeft,
      Math.ceil(L.yTitleSpace + tickLabelWidth + L.spacing.tickGap)
    );
    let plotWidth = width - left - L.right;
    const measured =
      chart.version >= 3
        ? measure(labels.map(shownLabel), sizes.category)
        : undefined;
    // Rotated x labels need extra room so they clear the axis title
    let labelLayout = xLabelLayout(
      labels,
      plotWidth,
      categoryCharWidth,
      measured,
      chart.version >= 4
    );
    if (labelLayout.rotate) {
      // A label slanted at -30° reaches left of its row by cos 30° of its
      // width, plus half its letter height (the top corner swings left too).
      // Without a y title band to take that, the first one would run off the
      // edge, so the margin grows to fit it. The first row sits at least half
      // a band in (bands pad 0.3 of a step; points half a step).
      const firstWidth =
        Math.min(Array.from(labels[0]).length, 16) * categoryCharWidth;
      const reach =
        firstWidth * Math.cos(Math.PI / 6) + 0.5 * 0.8 * sizes.category;
      const firstOffset = (0.5 * plotWidth) / (labels.length + 0.3);
      const needed = Math.ceil(reach - firstOffset + 2);
      if (needed > left) {
        left = needed;
        plotWidth = width - left - L.right;
        labelLayout = xLabelLayout(
          labels,
          plotWidth,
          categoryCharWidth,
          measured,
          chart.version >= 4
        );
      }
    }
    const plot: Plot = {
      left,
      top: L.top,
      width: plotWidth,
      height: height - L.top - L.bottom - labelLayout.extraHeight,
    };
    // Written so NaN fails too
    if (!(plot.width > 0 && plot.height > 0)) {
      throw new RangeError(
        `Chart: ${width} × ${height} leaves no room to plot`
      );
    }
    yScale.range([plot.top + plot.height, plot.top]);

    const xCenters = renderer.draw({
      sketch,
      out,
      plot,
      chart,
      yScale,
      yTicks,
      formatTick,
      rotateXLabels: labelLayout.rotate,
      num,
      text,
      sizes,
      spacing: L.spacing,
      hachureAngle,
    });

    const axisTitles: SvgElement[] = [];
    if (chart.xLabel) {
      axisTitles.push(
        text(
          "axisTitle",
          { x: width / 2, y: height - L.xTitleLift, "text-anchor": "middle" },
          chart.xLabel
        )
      );
    }
    if (chart.yLabel) {
      axisTitles.push(
        text(
          "axisTitle",
          {
            transform: "rotate(-90)",
            x: -(height / 2),
            y: L.yTitleBaseline,
            "text-anchor": "middle",
          },
          chart.yLabel
        )
      );
    }

    // Rows are evenly spaced in every chart type
    const n = xCenters.length;
    const step = n > 1 ? (xCenters[n - 1] - xCenters[0]) / (n - 1) : plot.width;
    const slots = xCenters.map((center, i) => {
      const x = Math.max(center - step / 2, plot.left);
      const right = Math.min(center + step / 2, plot.left + plot.width);
      return {
        label: chart.rows[i].label,
        x,
        width: right - x,
        top: plot.top,
        bottom: plot.top + plot.height,
      };
    });

    return { slots, axisTitles, plot, centers: xCenters };
  };

  const { slots, axisTitles, plot, centers } = chart.horizontal
    ? drawHorizontal({
        chart,
        width,
        height,
        layout: L,
        sizes,
        sketch,
        text,
        out,
        valueScale: yScale,
        ticks: yTicks,
        formatTick,
        measure,
        hachureAngle,
      })
    : drawVertical();

  // Version 3 writes an upright chart's target label over the marks, where
  // it's clearest, and the notes keep off it
  const avoid =
    chart.version >= 3 && !chart.horizontal
      ? drawTargetLabel({
          chart,
          sketch,
          text,
          out,
          plot,
          valueScale: yScale,
          centers,
          horizontal: false,
          fontSize: sizes.annotation,
          width,
          halo: palette === "app" ? HALO : {},
          letter: Math.max(0.6, charWidth),
          measure,
        })
      : undefined;

  // Notes go over the marks they point at
  drawNotes({
    avoid,
    chart,
    sketch,
    text,
    out,
    plot,
    valueScale: yScale,
    centers,
    horizontal: chart.horizontal,
    fontSize: sizes.annotation,
    halo: palette === "app",
    letter: Math.max(0.6, charWidth),
    measure,
  });

  return finish(
    slots,
    axisTitles,
    chart.series,
    chart.colors.map(pickedInk),
    chart.fill
  );
}

/**
 * Draws a chart definition (def.ts) as SVG markup. No DOM: it runs in Node.
 * The same definition and options always give byte-identical output.
 *
 * @returns the drawing's size, its inner SVG markup (no <svg> wrapper), and
 *   one slot per row in svg units
 */
export function renderChart(
  def: unknown,
  opts: RenderOptions = {}
): RenderResult {
  const precision = opts.precision ?? 2;
  const tree = renderTree(def, { ...opts, precision });
  const round = (value: number) => Number(formatNumber(value, precision));
  return {
    width: round(tree.width),
    height: round(tree.height),
    body: toMarkup(tree.nodes, precision),
    slots: tree.slots.map((slot) => ({
      label: slot.label,
      x: round(slot.x),
      width: round(slot.width),
      top: round(slot.top),
      bottom: round(slot.bottom),
      ...(slot.d === undefined ? {} : { d: slot.d }),
    })),
  };
}

/**
 * An axis title fitted to `room` (version 3): as it is if it fits; else
 * smaller, down to 4/5 of its size; else, where `wrap`, on two lines split
 * at a space; else cut, ending in "…"
 */
export function fitTitle(
  title: string,
  size: number,
  room: number,
  measure: (texts: string[], size: number) => number[],
  wrap: boolean
): { lines: string[]; size: number } {
  if (!title) return { lines: [], size };
  const full = measure([title], size)[0];
  if (full <= room) return { lines: [title], size };
  const smallest = size * 0.8;
  const shrunk = Math.max(smallest, Math.floor(((size * room) / full) * 2) / 2);
  if (measure([title], shrunk)[0] <= room) {
    return { lines: [title], size: shrunk };
  }
  if (wrap) {
    // The split at a space that leaves the longer line shortest
    const words = title.split(" ");
    let best: string[] | null = null;
    let longest = Infinity;
    for (let i = 1; i < words.length; i++) {
      const lines = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
      const widest = Math.max(...measure(lines, smallest));
      if (widest < longest) {
        longest = widest;
        best = lines;
      }
    }
    if (best && longest <= room) {
      // As large as the longer line allows
      const lineSize = Math.max(
        smallest,
        Math.min(size, Math.floor(((smallest * room) / longest) * 2) / 2)
      );
      return { lines: best, size: lineSize };
    }
  }
  const cut = fitLabels([title], [measure([title], smallest)[0]], room);
  return { lines: cut.labels, size: smallest };
}
