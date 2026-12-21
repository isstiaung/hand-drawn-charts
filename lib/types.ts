export interface DataRow {
  label: string;
  /** null is an empty cell: nothing is drawn, the row keeps its place */
  values: (number | null)[];
  /** A timeline's lane; rows with the same track share one */
  track?: string;
  /** Its own colour, where rows can have one (lib/snapshot.ts rowsColoured) */
  color?: ChartColor;
}

/**
 * A colour picked for a series or a row: a place in the palette
 * (lib/chart/paint.ts), or "muted", the grey that lets others stand out.
 * Not a CSS colour, so a chart stays legible, and the blog can draw it in
 * colours of its own.
 */
export type ChartColor = number | "muted";

export interface ChartData {
  title: string;
  xLabel: string;
  yLabel: string;
  seriesNames: string[];
  rows: DataRow[];
}

export const CHART_TYPES = [
  "grouped-bar",
  "stacked-bar",
  "line",
  "donut",
  "waffle",
  "timeline",
] as const;
export type ChartType = (typeof CHART_TYPES)[number];

/** Charts of a whole's parts: each row a part, each series a whole */
export const PART_CHARTS = ["donut", "waffle"] as const;
export type PartChartType = (typeof PART_CHARTS)[number];
export const isPartChart = (chart: ChartType): chart is PartChartType =>
  (PART_CHARTS as readonly string[]).includes(chart);

export const FILL_STYLES = [
  "hachure",
  "solid",
  "zigzag",
  "cross-hatch",
  "dots",
  "dashed",
  "zigzag-line",
] as const;
export type FillStyle = (typeof FILL_STYLES)[number];

/** Fonts the chart can use (lib/fonts.ts); the first is the default */
export const CHART_FONTS = ["shantell-sans", "xkcd"] as const;
export type ChartFont = (typeof CHART_FONTS)[number];

/** A dashed reference line (lib/chart/target.ts) */
export interface ChartTarget {
  value: number;
  label: string;
  /** "level": flat at the value; "pace": rising to it over the rows */
  as: "level" | "pace";
}

/** A hand-written note with an arrow to a row's value (lib/chart/notes.ts) */
export interface ChartNote {
  row: number;
  series: number;
  text: string;
}

export interface ChartOptions {
  /** Bars on their side; line charts ignore it */
  horizontal: boolean;
  /** Draw each series as its running total */
  cumulative: boolean;
  target: ChartTarget | null;
  /** A log value axis; only line charts with values above 0 use it */
  logScale: boolean;
  notes: ChartNote[];
  roughness: number;
  fillStyle: FillStyle;
  font: ChartFont;
  chartType: ChartType;
  /** roughjs seed so strokes stay stable across re-renders */
  seed: number;
  /** One per series; null is its usual colour */
  seriesColors: (ChartColor | null)[];
  /** Written with the value axis's numbers: "%", "$", "km" */
  unit: string;
  /** Before the number or after; null puts a currency sign before */
  unitBefore: boolean | null;
  /** Which ticks carry it; null: a word on the last, a sign on all */
  unitTicks: "last" | "all" | null;
  /** Where the value axis starts and ends; null fits the data */
  min: number | null;
  max: number | null;
}

/** Everything that defines a chart: what gets saved, shared, and undone. */
export type ChartSnapshot = ChartData & ChartOptions;

export interface TooltipData {
  x: number;
  y: number;
  label: string;
  items: {
    color: string;
    name: string;
    value: number | null;
    /** The running total so far, when the chart draws one */
    total?: number | null;
    /** A part's share of its whole, 0 to 1 */
    share?: number;
  }[];
}

/** What a picked colour is for */
export type ColorTarget = { kind: "series" | "row"; index: number };

/** What rows can be sorted by: a series (its index), their sum or label */
export type SortKey = number | "total" | "label";

export interface ChartStore extends ChartSnapshot {
  /**
   * The My Charts entry this chart is (lib/library.ts), saved with it, so a
   * reload knows which entry it belongs to. Not part of undo.
   */
  libraryId: string | null;
  setTitle: (title: string) => void;
  setXLabel: (xLabel: string) => void;
  setYLabel: (yLabel: string) => void;
  setChartType: (chartType: ChartType) => void;
  setHorizontal: (horizontal: boolean) => void;
  setCumulative: (cumulative: boolean) => void;
  setTarget: (target: ChartTarget | null) => void;
  setLogScale: (logScale: boolean) => void;
  addNote: () => void;
  updateNote: (index: number, change: Partial<ChartNote>) => void;
  deleteNote: (index: number) => void;
  setRoughness: (roughness: number) => void;
  setFillStyle: (fillStyle: FillStyle) => void;
  setFont: (font: ChartFont) => void;
  regenerateSeed: () => void;
  setUnit: (unit: string) => void;
  setUnitBefore: (unitBefore: boolean | null) => void;
  setUnitTicks: (unitTicks: ChartOptions["unitTicks"]) => void;
  setAxisEnd: (end: "min" | "max", value: number | null) => void;
  /** null goes back to the usual colour */
  setColor: (of: ColorTarget, color: ChartColor | null) => void;
  /** Greys every other series (or row), so this one stands out */
  highlight: (of: ColorTarget) => void;
  /** Every series and row back to its usual colour */
  resetColors: () => void;
  setSeriesName: (index: number, name: string) => void;
  setRowLabel: (rowIndex: number, label: string) => void;
  /** A timeline row's lane; blank puts it in the unnamed one */
  setRowTrack: (rowIndex: number, track: string) => void;
  setCellValue: (
    rowIndex: number,
    colIndex: number,
    value: number | null
  ) => void;
  addRow: () => void;
  deleteRow: (index: number) => void;
  moveRow: (from: number, to: number) => void;
  sortRows: (by: SortKey, descending: boolean) => void;
  addSeries: () => void;
  deleteSeries: (index: number) => void;
  importCsvData: (
    labels: string[],
    seriesNames: string[],
    data: (number | null)[][]
  ) => void;
  loadSnapshot: (snapshot: ChartSnapshot) => void;
  resetToDefaults: () => void;
}
