import {
  MAX_NOTES,
  MIN_LOG_VALUE,
  rowsTakeColor,
  type ChartDef,
} from "./chart/def";
import { APP_SERIES_COLORS } from "./chart/paint";
import {
  CHART_FONTS,
  CHART_TYPES,
  FILL_STYLES,
  isPartChart,
  type ChartColor,
  type ChartFont,
  type ChartNote,
  type ChartSnapshot,
  type ChartTarget,
  type ChartType,
  type DataRow,
  type FillStyle,
} from "./types";

/** Caps that keep untrusted input (share links, old saves, big CSVs) renderable. */
export const LIMITS = {
  rows: 1000,
  series: 50,
  textLength: 200,
  unitLength: 20,
  /** Beyond this, padded axis domains overflow to Infinity */
  absValue: 1e15,
} as const;

export function clampValue(value: number): number {
  return Math.min(Math.max(value, -LIMITS.absValue), LIMITS.absValue);
}

export const clampText = (text: string) => text.slice(0, LIMITS.textLength);

/**
 * A row with only the fields it has, always in this order: charts are
 * compared as JSON (lib/library.ts)
 */
export const makeRow = (
  label: string,
  values: DataRow["values"],
  track?: string,
  color?: ChartColor | null
): DataRow => ({
  label,
  values,
  ...(track ? { track } : {}),
  ...(color == null ? {} : { color }),
});

/** Whether this chart draws rows' own colours */
export const rowsColored = (
  chart: Pick<ChartSnapshot, "chartType" | "seriesNames">
) => rowsTakeColor(chart.chartType, chart.seriesNames.length);

/** Whether this chart draws series' colours: a part's or span's is its row's */
export const seriesColored = (chart: Pick<ChartSnapshot, "chartType">) =>
  !isPartChart(chart.chartType) && chart.chartType !== "timeline";

/**
 * The rows as the chart takes them: only a timeline's carry tracks, and
 * colours go only where rows can have them
 */
export const rowsFor = (
  chart: Pick<ChartSnapshot, "chartType" | "rows" | "seriesNames">
) =>
  chart.rows.map(({ label, values, track, color }) =>
    makeRow(
      label,
      values,
      chart.chartType === "timeline" ? track : undefined,
      rowsColored(chart) ? color : undefined
    )
  );

/** Whether the chart's bars lie on their side: only bars can */
export const isHorizontal = (
  chart: Pick<ChartSnapshot, "horizontal" | "chartType">
) =>
  chart.horizontal &&
  (chart.chartType === "grouped-bar" || chart.chartType === "stacked-bar");

/**
 * Why the log scale can't be used for this chart, or null when it can. A
 * log axis has no zero, so it's for line charts with every value above 0.
 */
export function logBlocker(
  chart: Pick<ChartSnapshot, "chartType" | "rows" | "target">
): string | null {
  if (chart.chartType !== "line") return "Log scale is for line charts.";
  const values = chart.rows.flatMap((r) => r.values);
  if (
    values.some((v) => v !== null && v < MIN_LOG_VALUE) ||
    (chart.target && chart.target.value < MIN_LOG_VALUE)
  ) {
    return "Log scale needs every value above 0.";
  }
  return null;
}

/** Why the axis's ends can't be used as they are, or null when they can */
export function axisBlocker(
  chart: Pick<
    ChartSnapshot,
    "min" | "max" | "logScale" | "chartType" | "rows" | "target"
  >
): string | null {
  const { min, max } = chart;
  if (min !== null && max !== null && min >= max) {
    return "The start needs to be below the end.";
  }
  if (
    chart.logScale &&
    !logBlocker(chart) &&
    [min, max].some((v) => v !== null && v < MIN_LOG_VALUE)
  ) {
    return "A log scale's ends need to be above 0.";
  }
  return null;
}

/** The optional fields of a definition that the editor has controls for */
type Extras = Pick<
  ChartDef,
  | "cumulative"
  | "target"
  | "scale"
  | "notes"
  | "colors"
  | "unit"
  | "unitBefore"
  | "unitTicks"
  | "min"
  | "max"
>;

/**
 * The definition's optional fields this chart uses: what the editor draws
 * and Copy for Blog writes. A pace target on sideways bars becomes a level
 * one, and the log scale applies only where it can.
 */
export function chartExtras(chart: ChartSnapshot): Extras {
  const extras: Extras = {};
  // A whole's parts have no axis for any of them
  if (isPartChart(chart.chartType)) return extras;
  if (chart.unit.trim()) {
    extras.unit = chart.unit.trim();
    if (chart.unitBefore !== null) extras.unitBefore = chart.unitBefore;
    if (chart.unitTicks !== null) extras.unitTicks = chart.unitTicks;
  }
  if (!axisBlocker(chart)) {
    if (chart.min !== null) extras.min = chart.min;
    if (chart.max !== null) extras.max = chart.max;
  }
  // A timeline takes a target, as a level marking "now", and nothing else
  if (chart.chartType === "timeline") {
    if (chart.target) {
      const { value, label } = chart.target;
      extras.target = { value, ...(label ? { label } : {}) };
    }
    return extras;
  }
  if (chart.seriesColors.some((color) => color !== null)) {
    extras.colors = chart.seriesColors;
  }
  if (chart.cumulative) extras.cumulative = true;
  if (chart.target) {
    const { value, label, as } = chart.target;
    extras.target = {
      value,
      ...(label ? { label } : {}),
      ...(as === "pace" && !isHorizontal(chart) ? { as } : {}),
    };
  }
  if (chart.logScale && !logBlocker(chart)) extras.scale = "log";
  // Notes the chart can place: on a row and series it has, with some text
  const notes = chart.notes.filter(
    (n) =>
      n.row < chart.rows.length &&
      n.series < (chart.rows[0]?.values.length ?? 0) &&
      n.text.trim() !== ""
  );
  if (notes.length) {
    extras.notes = notes.slice(0, MAX_NOTES).map(({ row, series, text }) => ({
      row,
      series,
      text,
    }));
  }
  return extras;
}

export function pickSnapshot(state: ChartSnapshot): ChartSnapshot {
  const {
    title,
    xLabel,
    yLabel,
    seriesNames,
    rows,
    chartType,
    horizontal,
    cumulative,
    target,
    logScale,
    notes,
    roughness,
    fillStyle,
    font,
    seed,
    seriesColors,
    unit,
    unitBefore,
    unitTicks,
    min,
    max,
  } = state;
  return {
    title,
    xLabel,
    yLabel,
    seriesNames,
    rows,
    chartType,
    horizontal,
    cumulative,
    target,
    logScale,
    notes,
    roughness,
    fillStyle,
    font,
    seed,
    seriesColors,
    unit,
    unitBefore,
    unitTicks,
    min,
    max,
  };
}

function text(value: unknown, fallback: string): string {
  return typeof value === "string" ? clampText(value) : fallback;
}

/** A number, or null for an empty cell (or anything that isn't a number) */
function numberValue(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value)
    ? clampValue(value)
    : null;
}

function readTarget(value: unknown): ChartTarget | null {
  if (!value || typeof value !== "object") return null;
  const t = value as Record<string, unknown>;
  const n = numberValue(t.value);
  if (n === null) return null;
  return {
    value: n,
    label: text(t.label, ""),
    as: t.as === "pace" ? "pace" : "level",
  };
}

const index = (value: unknown) =>
  typeof value === "number" && Number.isInteger(value) && value >= 0
    ? value
    : null;

function readNotes(value: unknown): ChartNote[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, MAX_NOTES).flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const n = item as Record<string, unknown>;
    const row = index(n.row);
    const series = index(n.series);
    const text =
      typeof n.text === "string" ? n.text.slice(0, LIMITS.textLength) : "";
    return row === null || series === null ? [] : [{ row, series, text }];
  });
}

/** A place in the palette or "muted"; anything else is no picked colour */
const readColor = (value: unknown): ChartColor | null =>
  value === "muted" ||
  (typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value < APP_SERIES_COLORS.length)
    ? value
    : null;

const bool = (value: unknown, fallback: boolean) =>
  typeof value === "boolean" ? value : fallback;

/**
 * Coerces untrusted input (a saved session, a share link) into a valid chart:
 * rows are padded or trimmed to the series count, bad scalar fields fall back
 * to `fallback`. Returns null when there is no usable data at all.
 */
export function sanitizeSnapshot(
  input: unknown,
  fallback: ChartSnapshot
): ChartSnapshot | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Record<string, unknown>;
  if (!Array.isArray(raw.seriesNames) || !Array.isArray(raw.rows)) return null;

  const seriesNames = raw.seriesNames
    .slice(0, LIMITS.series)
    .map((name, i) => text(name, `Series ${i + 1}`));
  const rows: DataRow[] = raw.rows.slice(0, LIMITS.rows).map((row, i) => {
    const r = (row && typeof row === "object" ? row : {}) as Record<
      string,
      unknown
    >;
    const values = Array.isArray(r.values) ? r.values : [];
    return makeRow(
      text(r.label, `Row ${i + 1}`),
      seriesNames.map((_, s) => numberValue(values[s])),
      text(r.track, ""),
      readColor(r.color)
    );
  });
  if (seriesNames.length === 0 || rows.length === 0) return null;

  const { roughness, seed } = raw;
  const colors = Array.isArray(raw.seriesColors) ? raw.seriesColors : [];
  return {
    title: text(raw.title, fallback.title),
    xLabel: text(raw.xLabel, fallback.xLabel),
    yLabel: text(raw.yLabel, fallback.yLabel),
    seriesNames,
    rows,
    chartType: CHART_TYPES.includes(raw.chartType as ChartType)
      ? (raw.chartType as ChartType)
      : fallback.chartType,
    horizontal: bool(raw.horizontal, fallback.horizontal),
    cumulative: bool(raw.cumulative, fallback.cumulative),
    target: raw.target === undefined ? fallback.target : readTarget(raw.target),
    logScale: bool(raw.logScale, fallback.logScale),
    // Notes for rows or series this chart doesn't have are dropped
    notes: (raw.notes === undefined
      ? fallback.notes
      : readNotes(raw.notes)
    ).filter((n) => n.row < rows.length && n.series < seriesNames.length),
    roughness:
      typeof roughness === "number" && Number.isFinite(roughness)
        ? Math.min(Math.max(roughness, 0), 4)
        : fallback.roughness,
    fillStyle: FILL_STYLES.includes(raw.fillStyle as FillStyle)
      ? (raw.fillStyle as FillStyle)
      : fallback.fillStyle,
    // Charts from before there was a choice take today's default
    font: CHART_FONTS.includes(raw.font as ChartFont)
      ? (raw.font as ChartFont)
      : fallback.font,
    seed:
      typeof seed === "number" &&
      Number.isInteger(seed) &&
      seed > 0 &&
      seed < 2 ** 31
        ? seed
        : fallback.seed,
    seriesColors: seriesNames.map((_, i) => readColor(colors[i])),
    unit:
      typeof raw.unit === "string" ? raw.unit.slice(0, LIMITS.unitLength) : "",
    unitBefore: typeof raw.unitBefore === "boolean" ? raw.unitBefore : null,
    unitTicks:
      raw.unitTicks === "last" || raw.unitTicks === "all"
        ? raw.unitTicks
        : null,
    min: numberValue(raw.min),
    max: numberValue(raw.max),
  };
}
