import { scaleLinear } from "d3-scale";
import type { Chart } from "./def";
import { tickFormatter } from "./format";
import { seriesInk } from "./paint";
import type { Plot, Spacing } from "./renderers/types";
import type { Sketch } from "./sketch";
import { drawTarget } from "./target";
import type { FontSizes, MakeText } from "./text";
import { fitLabels } from "./horizontal";
import { tickable } from "./scales";
import { el, type SvgElement } from "./tree";

interface TimelineOptions {
  chart: Chart;
  width: number;
  height: number;
  layout: {
    spacing: Spacing;
    top: number;
    bottom: number;
    right: number;
    yTitleSpace: number;
    yTitleBaseline: number;
    xTitleLift: number;
  };
  sizes: FontSizes;
  sketch: Sketch;
  text: MakeText;
  out: SvgElement[];
  measure: (texts: string[], size: number) => number[];
  hachureAngle: (index: number) => number;
  /** Paint a white halo behind span names, so they read over hatching */
  halo: boolean;
}

/** A row's span: from where it starts to where it ends */
interface Span {
  row: number;
  from: number;
  to: number;
}

const TICKS = 6;
/** Lane names may take up to this share of the width */
const MAX_LANE_SHARE = 0.3;

/**
 * Each row's span. With one value column a row ends at its value and
 * starts where the row before ended (the first at the lowest end, or 0),
 * like a life's stages by age; with two, its start and end are given. A
 * row with a gap draws nothing.
 */
export function spansOf(chart: Chart): Span[] {
  const spans: Span[] = [];
  if (chart.series.length === 1) {
    const ends = chart.rows.map((r) => r.values[0]);
    const present = ends.filter((v): v is number => v !== null);
    // The first span starts at 0 (ages, days), unless 0 is far from the
    // data, as with years: then it starts where it ends
    const lo = Math.min(...present);
    const hi = Math.max(...present);
    const step = present.length > 1 ? (hi - lo) / (present.length - 1) : lo;
    const yearLike = Number.isInteger(lo) && lo >= 1000 && hi <= 3000;
    const far = lo > 0 && (present.length > 1 ? lo > 4 * step : yearLike);
    let from = lo < 0 ? lo : far ? (present[0] ?? 0) : 0;
    chart.rows.forEach((row, i) => {
      const to = ends[i];
      if (to === null) return;
      spans.push({ row: i, from: Math.min(from, to), to: Math.max(from, to) });
      from = to;
    });
    return spans;
  }
  chart.rows.forEach((row, i) => {
    const [a, b] = row.values;
    if (a === null || a === undefined || b === null || b === undefined) return;
    spans.push({ row: i, from: Math.min(a, b), to: Math.max(a, b) });
  });
  return spans;
}

/**
 * A timeline: each row a span along the value axis, in lanes by `track`
 * (one lane without), each named inside its bar as far as it fits.
 * Returns a slot per row (its bar) and the axis titles: the lanes' title
 * (xLabel) at the left, the values' (yLabel) along the bottom.
 */
export function drawTimeline(o: TimelineOptions) {
  const { chart, width, height, layout: L, sizes, sketch, text, out } = o;
  const spans = spansOf(chart);

  // Lanes in the order their tracks first appear
  const lanes: string[] = [];
  for (const row of chart.rows) {
    const track = row.track ?? "";
    if (!lanes.includes(track)) lanes.push(track);
  }
  const named = lanes.some((t) => t !== "");
  // Long lane names are cut to fit their share of the width
  const fittedLanes = named
    ? fitLabels(lanes, o.measure(lanes, sizes.category), width * MAX_LANE_SHARE)
    : { labels: lanes, width: 0 };
  const laneLabelWidth = fittedLanes.width;

  // The axis covers every span (and a target), rounded out to tidy ticks
  const ends = spans.flatMap((s) => [s.from, s.to]);
  if (chart.target) ends.push(chart.target.value);
  let lo = ends.length ? Math.min(...ends) : 0;
  let hi = ends.length ? Math.max(...ends) : 10;
  if (lo === hi) {
    lo -= 1;
    hi += 1;
  }
  const scale = scaleLinear()
    .domain(tickable([lo, hi]))
    .nice(TICKS);
  // Whole numbers from 1000 to 3000 at every end are years: ticks on whole
  // years only, written "2016", not "2,016" (or "2,016.5")
  const years =
    ends.length > 0 &&
    ends.every((t) => Number.isInteger(t) && t >= 1000 && t <= 3000);
  const allTicks = scale.ticks(TICKS);
  const wholeTicks = allTicks.filter((t) => Number.isInteger(t));
  const ticks = years && wholeTicks.length >= 2 ? wholeTicks : allTicks;
  const formatTick = years
    ? (t: number) => `${t}${chart.unit}`
    : tickFormatter(scale, TICKS, chart.unit);
  const tickLabels = ticks.map(formatTick);
  const lastLabel = o.measure(tickLabels.slice(-1), sizes.tick)[0] ?? 0;
  const firstLabel = o.measure(tickLabels.slice(0, 1), sizes.tick)[0] ?? 0;

  const left = Math.ceil(
    Math.max(
      L.yTitleSpace + (named ? laneLabelWidth + L.spacing.tickGap : 0),
      firstLabel / 2 + 4
    )
  );
  const right = Math.max(L.right, Math.ceil(lastLabel / 2 + 2));
  const top = Math.max(L.top, chart.target?.label ? sizes.annotation + 10 : 0);
  const plot: Plot = {
    left,
    top,
    width: width - left - right,
    height: height - top - L.bottom,
  };
  if (!(plot.width > 0 && plot.height > 0)) {
    throw new RangeError(`Chart: ${width} × ${height} leaves no room to plot`);
  }
  scale.range([plot.left, plot.left + plot.width]);
  const bottom = plot.top + plot.height;

  // The time axis along the bottom, with upright grid lines
  out.push(
    sketch.line("x-axis", plot.left, bottom, plot.left + plot.width, bottom, {
      roughness: 0.8,
      stroke: "ink",
      strokeWidth: 1.5,
    })
  );
  ticks.forEach((tick, i) => {
    const x = scale(tick);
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

  const laneHeight = plot.height / lanes.length;
  const barHeight = Math.min(laneHeight * 0.62, sizes.category * 3.2);
  const laneOf = (row: number) => lanes.indexOf(chart.rows[row].track ?? "");
  if (named) {
    // Lanes closer than a line of text get every few named
    const laneEvery = Math.max(
      1,
      Math.ceil((sizes.category * 1.2) / laneHeight)
    );
    fittedLanes.labels.forEach((lane, i) => {
      // Rows with no track share an unnamed lane
      if (!lane || i % laneEvery !== 0) return;
      out.push(
        text(
          "category",
          {
            x: plot.left - L.spacing.tickGap,
            y:
              plot.top +
              laneHeight * (i + 0.5) +
              Math.round(sizes.category * 0.3),
            "text-anchor": "end",
          },
          lane
        )
      );
    });
  }

  drawTarget({
    chart,
    sketch,
    text,
    out,
    plot,
    valueScale: scale,
    centers: [],
    horizontal: true,
    fontSize: sizes.annotation,
    width,
  });

  // Spans, coloured by their place in their lane, so neighbours differ
  const counts: number[] = lanes.map(() => 0);
  const bars: SvgElement[] = [];
  const names: SvgElement[] = [];
  const slots = chart.rows.map((row) => ({
    label: row.label,
    x: plot.left,
    width: 0,
    top: plot.top,
    bottom: plot.top,
  }));
  for (const span of spans) {
    const lane = laneOf(span.row);
    const index = counts[lane]++;
    const x0 = scale(span.from);
    // A span of no length still shows, as a sliver
    const w = Math.max(scale(span.to) - x0, 6);
    const x = scale(span.to) - x0 < 6 ? x0 - 3 : x0;
    const y = plot.top + laneHeight * (lane + 0.5) - barHeight / 2;
    bars.push(
      sketch.rectangle(`span-${span.row}`, x, y, w, barHeight, {
        fill: seriesInk(index),
        fillStyle: chart.fill,
        roughness: chart.roughness * Math.min(1, barHeight / 18),
        bowing: Math.min(1, 250 / w),
        stroke: "ink",
        strokeWidth: 1.5,
        hachureAngle: o.hachureAngle(index),
      })
    );
    slots[span.row] = {
      label: chart.rows[span.row].label,
      x,
      width: w,
      top: y,
      bottom: y + barHeight,
    };

    // Its name inside, cut to fit; too narrow for even a letter, none
    const label = chart.rows[span.row].label;
    if (label) {
      const room = w - 10;
      const full = o.measure([label], sizes.category)[0];
      const chars = Array.from(label);
      const keep =
        full <= room
          ? chars.length
          : Math.floor((chars.length * room) / full) - 1;
      if (keep >= 1) {
        names.push(
          text(
            "category",
            {
              x: x + w / 2,
              y: y + barHeight / 2 + Math.round(sizes.category * 0.35),
              "text-anchor": "middle",
            },
            keep >= chars.length ? label : `${chars.slice(0, keep).join("")}…`,
            o.halo
              ? {
                  stroke: "white",
                  "stroke-width": 4,
                  "stroke-linejoin": "round",
                  "paint-order": "stroke",
                }
              : {}
          )
        );
      }
    }
  }
  out.push(el("g", { class: "sk-band" }, bars), ...names);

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
  return { slots, axisTitles };
}
