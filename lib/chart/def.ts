import {
  CHART_TYPES,
  FILL_STYLES,
  isPartChart,
  type ChartColor,
  type ChartType,
  type FillStyle,
} from "../types";
import { APP_SERIES_COLORS } from "./paint";

/**
 * The newest definition version this renderer reads.
 *
 * - Version 1 draws exactly as it always has, byte for byte.
 * - Version 2 adds optional fields an older renderer would skip without a
 *   word (horizontal, cumulative, target, scale, notes, null values, donut
 *   and waffle), so a definition using any of them must say v: 2 and an
 *   older renderer refuses it rather than drawing the wrong chart. Its
 *   layout also mends two things: a line's axis no longer pads across zero
 *   when the data stays on one side, and slanted labels too crowded to read
 *   are thinned.
 *
 * - Version 3 adds `unitBefore`, and draws more like a hand: lines are
 *   gone over twice and waver along their length, and their dots are
 *   scribbled; notes and an upright chart's target label keep clear of each
 *   other and of the marks; a word unit is spaced from its number ("60K
 *   INR") and a currency sign goes before it ("$10K"); counts get whole
 *   ticks; upright labels lie flat whenever they fit; sideways bars and
 *   timeline lanes name every row, smaller if need be, and lanes get as much
 *   room for names as bars; a timeline's overlapping spans get rows of their
 *   own in their lane, and a span's name that won't fit inside goes beside
 *   it, or is left out rather than cut below three letters; long axis
 *   titles shrink, then wrap, then are cut; tiny log ticks are written as
 *   decimals; and years are never grouped ("2014.5", not "2,014.5").
 *
 * - Version 4 adds `min` and `max` for the value axis, and reads better in
 *   a post: a note's arrow leaves from its text's nearest edge and never
 *   crosses it, a long note wraps to two lines, and a note sits as near
 *   its point as it can; a pace target's label sits against its line; an
 *   axis of percentages stops at 100% when the data does; a timeline's axis
 *   starts and ends close to its spans; slanted labels leave no gap below
 *   them; and a word unit is written once, on the last tick ("80 books"),
 *   unless `unitTicks` says "all".
 *
 * - Version 5 adds picked colours: `colors` for the series, and a row's own
 *   `color`. With neither, it draws exactly as version 4.
 *
 * - Version 6 adds no fields, and places words better. A note on a bar
 *   keeps to its own row: on sideways bars it's written against its bar
 *   (straight after a short one, with no arrow), never beside a neighbour's;
 *   on upright bars one too wide for its column takes a third line over its
 *   own bars; and text or an arrow across another row's bar counts against
 *   a spot. A target's label keeps off a series' line when there's clear
 *   room: a pace label that would run past the plot moves back along its
 *   line. A chart with no notes and no target label draws as version 5.
 *
 * - Version 7 adds no fields, and mends two of version 6's placements. A
 *   target's label leaves room around the point a note marks, and a note's
 *   arrow keeps off words already written, so a label and a note at the
 *   same end of a line don't cross. On sideways bars, a note whose bar
 *   reaches too far for the note to follow it is no longer written on the
 *   bar: text over its own bar counts for more than text in clear space
 *   beside a neighbour's. A chart with no notes draws as version 6.
 *
 * Bump it whenever a change would alter how an existing definition draws.
 */
export const CHART_DEF_VERSION = 7;

/** What a version 5 definition uses that version 4 lacks, if anything */
export function version5Features(def: {
  colors?: unknown;
  rows?: unknown;
}): string[] {
  const used: string[] = [];
  if (def.colors != null) used.push('"colors"');
  const rows = Array.isArray(def.rows) ? def.rows : [];
  if (rows.some((r) => (r as { color?: unknown } | null)?.color != null)) {
    used.push('a row\'s "color"');
  }
  return used;
}

/** What a version 4 definition uses that version 3 lacks, if anything */
export function version4Features(def: {
  min?: unknown;
  max?: unknown;
  unitTicks?: unknown;
}): string[] {
  const used: string[] = [];
  if (def.min != null) used.push('"min"');
  if (def.max != null) used.push('"max"');
  if (def.unitTicks != null) used.push('"unitTicks"');
  return used;
}

/** What a version 3 definition uses that version 2 lacks, if anything */
export function version3Features(def: { unitBefore?: unknown }): string[] {
  // null counts as not given, as older readers always took it
  return def.unitBefore != null ? ['"unitBefore"'] : [];
}

/** What a version 2 definition uses that version 1 lacks, if anything */
export function version2Features(def: {
  chart?: unknown;
  horizontal?: unknown;
  cumulative?: unknown;
  target?: unknown;
  scale?: unknown;
  notes?: unknown;
  rows?: unknown;
}): string[] {
  const used: string[] = [];
  if (
    def.chart === "donut" ||
    def.chart === "waffle" ||
    def.chart === "timeline"
  ) {
    used.push(`a ${def.chart}`);
  }
  if (def.horizontal === true) used.push('"horizontal"');
  if (def.cumulative === true) used.push('"cumulative"');
  // null counts as not given, as version 1 readers always took it
  if (def.target != null) used.push('"target"');
  if (def.scale != null && def.scale !== "linear") used.push('"scale"');
  if (Array.isArray(def.notes) && def.notes.length > 0) used.push('"notes"');
  const rows = Array.isArray(def.rows) ? def.rows : [];
  if (
    rows.some(
      (r) =>
        r &&
        typeof r === "object" &&
        Array.isArray((r as { values?: unknown }).values) &&
        (r as { values: unknown[] }).values.includes(null)
    )
  ) {
    used.push("empty (null) values");
  }
  return used;
}

/**
 * A chart as data: what "Copy for Blog" writes, and what renderChart reads.
 * Everything but `chart`, `series` and `rows` is optional.
 */
export interface ChartDef {
  /** Format version; missing means 1 */
  v?: number;
  type?: "sketch";
  chart: ChartType;
  /** Bars run sideways, with the row labels down the left (bar charts only) */
  horizontal?: boolean;
  title?: string;
  /** Names the rows' axis: along the bottom, or the left when horizontal */
  xLabel?: string;
  /** Names the values' axis: the left, or along the bottom when horizontal */
  yLabel?: string;
  series: string[];
  /**
   * A null value draws nothing, but its row keeps its place on the axis.
   * In a timeline, `track` puts a row's span in a lane of its own name.
   */
  rows: {
    label: string;
    values: (number | null)[];
    track?: string;
    /**
     * Version 5: the row's own colour, on a donut, waffle or timeline, or
     * on bars of a single series (to pick one bar out)
     */
    color?: ChartColor;
  }[];
  /**
   * Version 5: each series' colour, on bars and lines: a place in the
   * palette from 0, "muted" for a grey that lets the others stand out, or
   * null for its usual one
   */
  colors?: (ChartColor | null)[];
  /** Draw each series as its running total down the rows (nulls add nothing) */
  cumulative?: boolean;
  /**
   * A dashed reference line: "level" (default) across the plot at `value`;
   * "pace" rising from 0 to `value` over the rows, as a target's pace would
   * (upright charts only). `label` is written beside it.
   */
  target?: { value: number; label?: string; as?: "level" | "pace" };
  /** "log" spaces values by order of magnitude (line charts, values above 0) */
  scale?: "linear" | "log";
  /**
   * Hand-written notes, each with an arrow to a point: `row` is a row's
   * index (a fraction falls between rows) or its label; the arrow points
   * at that row's value for `series` (default 0), or at `value` if given.
   */
  notes?: {
    row: number | string;
    series?: number;
    value?: number;
    text: string;
  }[];
  /** roughjs roughness, 0 to 4 */
  roughness?: number;
  fill?: FillStyle;
  /** Positive integer; the same seed draws the same strokes */
  seed?: number;
  /**
   * Written with tick labels, after any abbreviation: "%", "km". From
   * version 3 a unit starting with a letter is spaced from its number
   * ("5 km"), and a currency sign goes before it ("$10K")
   */
  unit?: string;
  /**
   * Version 3: write the unit before the number ("INR 60K") or after it
   * ("10K $"); by default only a currency sign goes before
   */
  unitBefore?: boolean;
  /**
   * Version 4: where the value axis starts and ends (the time axis, on a
   * timeline). A value beyond either still shows: the axis reaches it
   */
  min?: number;
  max?: number;
  /**
   * Version 4: which ticks carry the unit: "last" (the highest) or "all".
   * By default a word unit goes on the last ("80 books") and a sign on all
   * ("20%", "$5K")
   */
  unitTicks?: "last" | "all";
}

/** Beyond this, padded axes overflow; the editor clamps to it too. */
export const MAX_VALUE = 1e15;

/** The smallest value a log axis takes: far smaller, its ends underflow */
export const MIN_LOG_VALUE = 1e-300;

/** A validated definition, with every default filled in. */
export interface Chart {
  /** Each version draws exactly as it did when it shipped (CHART_DEF_VERSION) */
  version: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  chart: ChartType;
  horizontal: boolean;
  title: string;
  xLabel: string;
  yLabel: string;
  series: string[];
  rows: {
    label: string;
    values: (number | null)[];
    track?: string;
    color?: ChartColor;
  }[];
  /** One per series; null is its usual colour */
  colors: (ChartColor | null)[];
  cumulative: boolean;
  target: { value: number; label: string; as: "level" | "pace" } | null;
  scale: "linear" | "log";
  /** Rows resolved to indexes; value null means "the series' own value" */
  notes: { row: number; series: number; value: number | null; text: string }[];
  roughness: number;
  fill: FillStyle;
  seed: number;
  unit: string;
  /** Whether the unit goes before the number (version 3; else after) */
  unitBefore: boolean;
  /** The value axis's given ends (version 4), or null for fitted */
  min: number | null;
  max: number | null;
  /** Which ticks carry the unit (version 4), or null for the unit's own way */
  unitTicks: "last" | "all" | null;
}

function fail(message: string): never {
  throw new Error(`Chart definition: ${message}`);
}

const text = (value: unknown, field: string): string => {
  if (value === undefined) return "";
  if (typeof value !== "string") fail(`"${field}" must be a string`);
  return value;
};

/** Whether a chart's rows can have colours of their own, not just its series */
export const rowsTakeColor = (chart: ChartType, seriesCount: number) =>
  isPartChart(chart) ||
  chart === "timeline" ||
  (chart !== "line" && seriesCount === 1);

/** A picked colour (null for none), checked */
function readColor(value: unknown, name: string): ChartColor | null {
  if (value == null || value === "muted") return value ?? null;
  const last = APP_SERIES_COLORS.length - 1;
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < 0 ||
    value > last
  ) {
    fail(`${name} must be a whole number from 0 to ${last}, or "muted"`);
  }
  return value;
}

/** At most this many notes: past it a chart is all notes */
export const MAX_NOTES = 50;

function readNotes(
  input: unknown,
  rows: { label: string }[],
  seriesCount: number
): Chart["notes"] {
  if (input == null) return [];
  if (!Array.isArray(input)) fail('"notes" must be a list');
  if (input.length > MAX_NOTES) fail(`"notes" has more than ${MAX_NOTES}`);
  return input.map((note: unknown, i) => {
    const name = `note ${i + 1}`;
    if (!note || typeof note !== "object" || Array.isArray(note)) {
      fail(`${name} isn't an object`);
    }
    const n = note as Record<string, unknown>;
    let row: number;
    if (typeof n.row === "string") {
      row = rows.findIndex((r) => r.label === n.row);
      if (row < 0) fail(`${name}: no row is labelled ${JSON.stringify(n.row)}`);
    } else if (typeof n.row === "number" && Number.isFinite(n.row)) {
      if (n.row < 0 || n.row > rows.length - 1) {
        fail(`${name}: row ${n.row} is outside rows 0 to ${rows.length - 1}`);
      }
      row = n.row;
    } else {
      fail(`${name} needs a row: an index or a row's label`);
    }
    const series = n.series ?? 0;
    if (
      typeof series !== "number" ||
      !Number.isInteger(series) ||
      series < 0 ||
      series >= seriesCount
    ) {
      fail(
        `${name}: series must be a whole number from 0 to ${seriesCount - 1}`
      );
    }
    let value: number | null = null;
    if (n.value !== undefined) {
      if (typeof n.value !== "number" || !Number.isFinite(n.value)) {
        fail(`${name}: value must be a number`);
      }
      if (Math.abs(n.value) > MAX_VALUE)
        fail(`${name}: value is beyond ±${MAX_VALUE}`);
      value = n.value;
    }
    const text = n.text;
    if (typeof text !== "string" || text.trim() === "") {
      fail(`${name} needs some text`);
    }
    return { row, series, value, text };
  });
}

/** Checks a definition (from JSON, so typed as unknown) and fills defaults; throws a clear Error on anything it can't draw. */
export function readChartDef(input: unknown): Chart {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    fail("expected an object");
  }
  const def = input as Record<string, unknown>;

  const v: unknown = def.v ?? 1;
  if (
    v !== 1 &&
    v !== 2 &&
    v !== 3 &&
    v !== 4 &&
    v !== 5 &&
    v !== 6 &&
    v !== 7
  ) {
    fail(
      `version ${JSON.stringify(v)} isn't supported (this renderer reads versions 1 to 7)`
    );
  }
  // Each version stays what it always meant: a reader that only knows it
  // must never be handed a chart it would draw wrongly
  if (v === 1) {
    const used = version2Features(def);
    if (used.length) fail(`${used.join(", ")} needs "v": 2`);
  }
  if (v < 3) {
    const used = version3Features(def);
    if (used.length) fail(`${used.join(", ")} needs "v": 3`);
  }
  if (v < 4) {
    const used = version4Features(def);
    if (used.length) fail(`${used.join(", ")} needs "v": 4`);
  }
  if (v < 5) {
    const used = version5Features(def);
    if (used.length) fail(`${used.join(", ")} needs "v": 5`);
  }
  if (def.type !== undefined && def.type !== "sketch") {
    fail(`type ${JSON.stringify(def.type)} isn't "sketch"`);
  }

  const chart = def.chart;
  if (!CHART_TYPES.includes(chart as ChartType)) {
    fail(
      `chart ${JSON.stringify(chart)} isn't one of ${CHART_TYPES.join(", ")}`
    );
  }
  const horizontal = def.horizontal ?? false;
  if (typeof horizontal !== "boolean")
    fail('"horizontal" must be true or false');
  if (horizontal && chart === "line") {
    fail('"horizontal" applies to bar charts, not line charts');
  }
  const fill = def.fill ?? "hachure";
  if (!FILL_STYLES.includes(fill as FillStyle)) {
    fail(`fill ${JSON.stringify(fill)} isn't one of ${FILL_STYLES.join(", ")}`);
  }

  if (!Array.isArray(def.series) || def.series.length === 0) {
    fail("needs at least one series");
  }
  const series = def.series.map((name, i) => text(name, `series[${i}]`));

  if (!Array.isArray(def.rows) || def.rows.length === 0) {
    fail("needs at least one row");
  }
  const rows = def.rows.map((row: unknown, i) => {
    if (!row || typeof row !== "object") fail(`row ${i + 1} isn't an object`);
    const r = row as Record<string, unknown>;
    const label = text(r.label, `rows[${i}].label`);
    const name = `row ${i + 1}${label ? ` ("${label}")` : ""}`;
    if (!Array.isArray(r.values) || r.values.length !== series.length) {
      fail(`${name} needs ${series.length} values, one per series`);
    }
    const values = r.values.map((value: unknown, j) => {
      if (value === null) return null;
      if (typeof value !== "number" || !Number.isFinite(value)) {
        fail(`${name}: value ${j + 1} isn't a number`);
      }
      if (Math.abs(value) > MAX_VALUE) {
        fail(`${name}: value ${j + 1} is beyond ±${MAX_VALUE}`);
      }
      return value;
    });
    // null counts as not given, as version 1 readers always took it
    if (r.track != null && chart !== "timeline") {
      fail(`${name}: "track" is for timelines`);
    }
    const track =
      r.track == null ? undefined : text(r.track, `rows[${i}].track`);
    const color = readColor(r.color, `${name}: "color"`);
    if (color !== null && !rowsTakeColor(chart as ChartType, series.length)) {
      fail(
        `${name}: "color" is for donuts, waffles, timelines and bars of one series`
      );
    }
    return {
      label,
      values,
      ...(track === undefined ? {} : { track }),
      ...(color === null ? {} : { color }),
    };
  });

  const colors: (ChartColor | null)[] = series.map(() => null);
  if (def.colors != null) {
    if (!Array.isArray(def.colors)) fail('"colors" must be a list');
    if (isPartChart(chart as ChartType) || chart === "timeline") {
      fail(`"colors" doesn't apply to a ${chart}: give its rows a "color"`);
    }
    if (def.colors.length > series.length) {
      fail(`"colors" has more than one per series`);
    }
    def.colors.forEach((value: unknown, i) => {
      colors[i] = readColor(value, `colors[${i}]`);
    });
  }

  const cumulative = def.cumulative ?? false;
  if (typeof cumulative !== "boolean") {
    fail('"cumulative" must be true or false');
  }

  let target: Chart["target"] = null;
  if (def.target != null) {
    const t = def.target as Record<string, unknown> | null;
    if (!t || typeof t !== "object" || Array.isArray(t)) {
      fail('"target" must be an object with a value');
    }
    if (typeof t.value !== "number" || !Number.isFinite(t.value)) {
      fail("target.value must be a number");
    }
    if (Math.abs(t.value) > MAX_VALUE) {
      fail(`target.value is beyond ±${MAX_VALUE}`);
    }
    const as = t.as ?? "level";
    if (as !== "level" && as !== "pace") {
      fail(`target.as ${JSON.stringify(as)} isn't "level" or "pace"`);
    }
    if (as === "pace" && horizontal) {
      fail('a "pace" target needs an upright chart, not a horizontal one');
    }
    target = { value: t.value, label: text(t.label, "target.label"), as };
  }

  const notes = readNotes(def.notes, rows, series.length);

  const scale = def.scale ?? "linear";
  if (scale !== "linear" && scale !== "log") {
    fail(`scale ${JSON.stringify(scale)} isn't "linear" or "log"`);
  }
  if (scale === "log") {
    // Bars measure from zero, which a log axis doesn't have
    if (chart !== "line") fail('a "log" scale is for line charts');
    rows.forEach((row, i) =>
      row.values.forEach((value, j) => {
        if (value !== null && value <= 0) {
          fail(
            `a "log" scale needs values above 0, and row ${i + 1} value ${j + 1} is ${value}`
          );
        }
        // Far smaller, the axis's rounded-out end underflows to 0
        if (value !== null && value < MIN_LOG_VALUE) {
          fail(
            `a "log" scale needs values of at least ${MIN_LOG_VALUE}, and row ${i + 1} value ${j + 1} is ${value}`
          );
        }
      })
    );
    if (target && target.value < MIN_LOG_VALUE) {
      fail('a "log" scale needs a target above 0');
    }
    notes.forEach((note, i) => {
      if (note.value !== null && note.value < MIN_LOG_VALUE) {
        fail(`a "log" scale needs note ${i + 1}'s value above 0`);
      }
    });
  }

  // A whole's parts have no axis to put options on. (A negative part is
  // drawn as nothing, as a part of 0 is.)
  if (isPartChart(chart as ChartType)) {
    for (const [field, set] of [
      ["horizontal", horizontal],
      ["cumulative", cumulative],
      ["target", target !== null],
      ["notes", notes.length > 0],
      ["scale", scale !== "linear"],
    ] as const) {
      if (set) fail(`"${field}" doesn't apply to a ${chart}`);
    }
  }

  // A timeline: spans along one axis; a level target can mark "now"
  if (chart === "timeline") {
    for (const [field, set] of [
      ["horizontal", horizontal],
      ["cumulative", cumulative],
      ["notes", notes.length > 0],
      ["scale", scale !== "linear"],
    ] as const) {
      if (set) fail(`"${field}" doesn't apply to a timeline`);
    }
    if (target?.as === "pace") {
      fail('a timeline\'s target is a level, not a "pace"');
    }
  }

  const roughness = def.roughness ?? 1.5;
  if (typeof roughness !== "number" || !Number.isFinite(roughness)) {
    fail("roughness must be a number");
  }
  // The value axis's ends, if given
  const end = (field: "min" | "max"): number | null => {
    const value = def[field];
    if (value == null) return null;
    if (typeof value !== "number" || !Number.isFinite(value)) {
      fail(`"${field}" must be a number`);
    }
    if (Math.abs(value) > MAX_VALUE) fail(`"${field}" is beyond ±${MAX_VALUE}`);
    if (isPartChart(chart as ChartType)) {
      fail(`"${field}" doesn't apply to a ${chart}`);
    }
    if (scale === "log" && value < MIN_LOG_VALUE) {
      fail(`a "log" scale needs "${field}" above 0`);
    }
    return value;
  };
  const min = end("min");
  const max = end("max");
  if (min !== null && max !== null && min >= max) {
    fail(`"min" (${min}) must be less than "max" (${max})`);
  }

  const unitTicks = def.unitTicks ?? null;
  if (unitTicks !== null && unitTicks !== "last" && unitTicks !== "all") {
    fail(`unitTicks ${JSON.stringify(unitTicks)} isn't "last" or "all"`);
  }

  const unit = text(def.unit, "unit");
  const unitBefore = def.unitBefore ?? isCurrency(unit);
  if (typeof unitBefore !== "boolean") {
    fail('"unitBefore" must be true or false');
  }
  const seed = def.seed ?? 42;
  if (typeof seed !== "number" || !Number.isInteger(seed) || seed < 1) {
    fail("seed must be a positive integer");
  }

  return {
    version: v,
    chart: chart as ChartType,
    horizontal,
    title: text(def.title, "title"),
    xLabel: text(def.xLabel, "xLabel"),
    yLabel: text(def.yLabel, "yLabel"),
    series,
    rows,
    colors,
    cumulative,
    target,
    scale,
    notes,
    roughness: Math.min(Math.max(roughness, 0), 4),
    fill: fill as FillStyle,
    seed,
    unit,
    // Older versions always wrote it after, unspaced
    unitBefore: v >= 3 && unitBefore,
    min,
    max,
    unitTicks,
  };
}

/** A currency sign, perhaps with a country's letters: "$", "€", "US$", "R$" */
const isCurrency = (unit: string) => /^\p{Lu}{0,3}\p{Sc}$/u.test(unit.trim());
