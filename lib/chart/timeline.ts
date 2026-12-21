import { scaleLinear } from "d3-scale";
import type { Chart } from "./def";
import { format, precisionFixed } from "d3-format";
import { affix, tickFormatter, type Unit } from "./format";
import { axisEnds, unitOnce } from "./ends";
import { pickedInk } from "./paint";
import type { Plot, Spacing } from "./renderers/types";
import type { Sketch } from "./sketch";
import { drawTarget } from "./target";
import type { FontSizes, MakeText } from "./text";
import { fitLabels, graphemes, rowLabelSize } from "./horizontal";
import { tickable } from "./scales";
import { el, type SvgElement } from "./tree";

interface TimelineOptions {
  chart: Chart;
  /** The unit, as the version writes it */
  unit: Unit;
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
/** ...and from version 3, as much as sideways bars' names */
const MAX_LANE_SHARE_V3 = 0.4;
/** A name cut shorter than this many letters says nothing: version 3 drops it */
const MIN_NAME = 3;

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
  const v3 = chart.version >= 3;
  const laneOf = (row: number) => lanes.indexOf(chart.rows[row].track ?? "");

  // Version 3 gives spans that overlap in time rows of their own within
  // their lane, each in the first row it fits; earlier ones overprinted
  const subRow = new Map<number, number>();
  const packed: Span[][][] = lanes.map(() => [[]]);
  for (const span of spans) {
    const rows = packed[laneOf(span.row)];
    let r = v3
      ? rows.findIndex((row) =>
          row.every((s) => s.to <= span.from || s.from >= span.to)
        )
      : 0;
    if (r < 0) r = rows.push([]) - 1;
    rows[r].push(span);
    subRow.set(span.row, r);
  }
  const rowsIn = packed.map((rows) => rows.length);
  // Where each lane starts, counting rows from the top
  const laneStart = rowsIn.map((_, i) =>
    rowsIn.slice(0, i).reduce((a, b) => a + b, 0)
  );
  const totalRows = laneStart[lanes.length - 1] + rowsIn[lanes.length - 1];

  const top = Math.max(L.top, chart.target?.label ? sizes.annotation + 10 : 0);
  // Version 3 names every lane, in smaller letters where lanes are close
  const laneSize = v3
    ? rowLabelSize(
        sizes.category,
        ((height - top - L.bottom) / totalRows) * Math.min(...rowsIn)
      )
    : sizes.category;
  // Long lane names are cut to fit their share of the width
  const fittedLanes = named
    ? fitLabels(
        lanes,
        o.measure(lanes, laneSize),
        width * (v3 ? MAX_LANE_SHARE_V3 : MAX_LANE_SHARE)
      )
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
  // years only, written "2016", not "2,016" (or "2,016.5"). Version 3 takes
  // any ends in that range as years, mid-year ones too ("2014.5")
  const years =
    ends.length > 0 &&
    ends.every(
      (t) =>
        (chart.version >= 3 || Number.isInteger(t)) && t >= 1000 && t <= 3000
    );
  let allTicks = scale.ticks(TICKS);
  const v4 = chart.version >= 4 ? axisEnds(chart, ends) : null;
  if (v4) {
    // Ends close to the spans: rounded out to a part of the tick step (a
    // 20-year step ends on a 5), not a whole step, and to min and max
    const step = allTicks.length > 1 ? allTicks[1] - allTicks[0] : hi - lo || 1;
    const lead = step / 10 ** Math.floor(Math.log10(step) + 1e-9);
    const part = step / (lead < 1.5 ? 2 : lead < 3 ? 4 : 5);
    const [a, b] = v4.ends(
      [Math.floor(lo / part + 1e-9) * part, Math.ceil(hi / part - 1e-9) * part],
      false
    );
    scale.domain([a, b]);
    if ((b - a) / step > TICKS * 2) {
      // A far min or max: ticks to suit the axis it made
      allTicks = scale.ticks(TICKS);
    } else {
      // The same step's ticks, inside the new ends
      allTicks = [];
      const last = Math.floor(b / step + 1e-9);
      for (let k = Math.ceil(a / step - 1e-9); k <= last; k++) {
        allTicks.push(Number((k * step).toPrecision(12)));
      }
    }
  }
  const wholeTicks = allTicks.filter((t) => Number.isInteger(t));
  const ticks = years && wholeTicks.length >= 2 ? wholeTicks : allTicks;
  const yearFormat = format(
    `.${ticks.length > 1 ? precisionFixed(Math.abs(ticks[1] - ticks[0])) : 0}f`
  );
  const withUnit = (unit: Unit) =>
    !years
      ? tickFormatter(scale, TICKS, unit)
      : chart.version >= 3
        ? (t: number) => affix(unit)(yearFormat(t))
        : (t: number) => `${t}${chart.unit}`;
  // Version 4 writes a word unit once, on the last tick
  const formatTick = unitOnce(
    withUnit(o.unit),
    withUnit(""),
    v4?.once ? ticks : null
  );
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

  // Each lane is as many rows tall as it has (one, before version 3)
  const unit = plot.height / totalRows;
  const barHeight = Math.min(unit * 0.62, sizes.category * 3.2);
  if (named) {
    // Lanes closer than a line of text get every few named
    const laneEvery = Math.max(
      1,
      Math.ceil((laneSize * 1.2) / (unit * Math.min(...rowsIn)))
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
              unit * (laneStart[i] + rowsIn[i] / 2) +
              Math.round(laneSize * 0.3),
            "text-anchor": "end",
          },
          lane,
          laneSize === sizes.category ? {} : { "font-size": laneSize }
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

  // Where a span is drawn: a sliver, at least, for one of no length
  const extent = (span: Span) => {
    const x0 = scale(span.from);
    return {
      x: scale(span.to) - x0 < 6 ? x0 - 3 : x0,
      w: Math.max(scale(span.to) - x0, 6),
    };
  };
  // What's taken along each lane's row, for names written beside a span
  const taken = new Map<string, [number, number][]>();
  const rowKey = (span: Span) => `${laneOf(span.row)}-${subRow.get(span.row)}`;
  for (const span of spans) {
    const { x, w } = extent(span);
    const key = rowKey(span);
    taken.set(key, [...(taken.get(key) ?? []), [x, x + w]]);
  }
  const halo: Record<string, string | number> = o.halo
    ? {
        stroke: "white",
        "stroke-width": 4,
        "stroke-linejoin": "round",
        "paint-order": "stroke",
      }
    : {};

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
    const { x, w } = extent(span);
    const y =
      plot.top +
      unit * (laneStart[lane] + (subRow.get(span.row) ?? 0) + 0.5) -
      barHeight / 2;
    bars.push(
      sketch.rectangle(`span-${span.row}`, x, y, w, barHeight, {
        fill: pickedInk(chart.rows[span.row].color, index),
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

    const label = chart.rows[span.row].label;
    if (!label) continue;
    const room = w - 10;
    const full = o.measure([label], sizes.category)[0];
    const baseline = y + barHeight / 2 + Math.round(sizes.category * 0.35);
    const name = (at: number, anchor: string, shown: string) =>
      names.push(
        text(
          "category",
          { x: at, y: baseline, "text-anchor": anchor },
          shown,
          halo
        )
      );
    if (!v3) {
      // Its name inside, cut to fit; too narrow for even a letter, none
      const chars = Array.from(label);
      const keep =
        full <= room
          ? chars.length
          : Math.floor((chars.length * room) / full) - 1;
      if (keep >= 1) {
        name(
          x + w / 2,
          "middle",
          keep >= chars.length ? label : `${chars.slice(0, keep).join("")}…`
        );
      }
      continue;
    }
    // Version 3: inside if it fits; else beside the span, where its row is
    // free; else cut inside, unless that leaves too little to read
    if (full <= room) {
      name(x + w / 2, "middle", label);
      continue;
    }
    const row = taken.get(rowKey(span)) ?? [];
    const free = (a: number, b: number) =>
      a >= plot.left &&
      b <= plot.left + plot.width &&
      row.every(([c, d]) => d <= a || c >= b);
    if (free(x + w + 2, x + w + 6 + full + 4)) {
      row.push([x + w + 2, x + w + 6 + full + 4]);
      name(x + w + 6, "start", label);
      continue;
    }
    if (free(x - 6 - full - 4, x - 2)) {
      row.push([x - 6 - full - 4, x - 2]);
      name(x - 6, "end", label);
      continue;
    }
    const cut = fitLabels([label], [full], room).labels[0];
    if (graphemes(cut).length - 1 >= MIN_NAME) name(x + w / 2, "middle", cut);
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
