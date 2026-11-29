import {
  CHART_TYPES,
  FILL_STYLES,
  isPartChart,
  type ChartType,
  type FillStyle,
} from "../types";

/** The definition format's version; bump it when a change would break readers. */
export const CHART_DEF_VERSION = 1;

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
  /** A null value draws nothing, but its row keeps its place on the axis */
  rows: { label: string; values: (number | null)[] }[];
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
  /** Appended to tick labels after any abbreviation: "%", " km" */
  unit?: string;
}

/** Beyond this, padded axes overflow; the editor clamps to it too. */
export const MAX_VALUE = 1e15;

/** A validated definition, with every default filled in. */
export interface Chart {
  chart: ChartType;
  horizontal: boolean;
  title: string;
  xLabel: string;
  yLabel: string;
  series: string[];
  rows: { label: string; values: (number | null)[] }[];
  cumulative: boolean;
  target: { value: number; label: string; as: "level" | "pace" } | null;
  scale: "linear" | "log";
  /** Rows resolved to indexes; value null means "the series' own value" */
  notes: { row: number; series: number; value: number | null; text: string }[];
  roughness: number;
  fill: FillStyle;
  seed: number;
  unit: string;
}

function fail(message: string): never {
  throw new Error(`Chart definition: ${message}`);
}

const text = (value: unknown, field: string): string => {
  if (value === undefined) return "";
  if (typeof value !== "string") fail(`"${field}" must be a string`);
  return value;
};

/** At most this many notes: past it a chart is all notes */
export const MAX_NOTES = 50;

function readNotes(
  input: unknown,
  rows: { label: string }[],
  seriesCount: number
): Chart["notes"] {
  if (input === undefined) return [];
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

  const v = def.v ?? CHART_DEF_VERSION;
  if (v !== CHART_DEF_VERSION) {
    fail(
      `version ${JSON.stringify(v)} isn't supported (this renderer reads version ${CHART_DEF_VERSION})`
    );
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
    return { label, values };
  });

  const cumulative = def.cumulative ?? false;
  if (typeof cumulative !== "boolean") {
    fail('"cumulative" must be true or false');
  }

  let target: Chart["target"] = null;
  if (def.target !== undefined) {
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
      })
    );
    if (target && target.value <= 0) {
      fail('a "log" scale needs a target above 0');
    }
    notes.forEach((note, i) => {
      if (note.value !== null && note.value <= 0) {
        fail(`a "log" scale needs note ${i + 1}'s value above 0`);
      }
    });
  }

  // A whole's parts can't be negative, and have no axis to put options on
  if (isPartChart(chart as ChartType)) {
    rows.forEach((row, i) =>
      row.values.forEach((value, j) => {
        if (value !== null && value < 0) {
          fail(
            `a ${chart} needs parts of 0 or more, and row ${i + 1} value ${j + 1} is ${value}`
          );
        }
      })
    );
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

  const roughness = def.roughness ?? 1.5;
  if (typeof roughness !== "number" || !Number.isFinite(roughness)) {
    fail("roughness must be a number");
  }
  const seed = def.seed ?? 42;
  if (typeof seed !== "number" || !Number.isInteger(seed) || seed < 1) {
    fail("seed must be a positive integer");
  }

  return {
    chart: chart as ChartType,
    horizontal,
    title: text(def.title, "title"),
    xLabel: text(def.xLabel, "xLabel"),
    yLabel: text(def.yLabel, "yLabel"),
    series,
    rows,
    cumulative,
    target,
    scale,
    notes,
    roughness: Math.min(Math.max(roughness, 0), 4),
    fill: fill as FillStyle,
    seed,
    unit: text(def.unit, "unit"),
  };
}
