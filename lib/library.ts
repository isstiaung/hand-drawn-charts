import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { pickSnapshot, sanitizeSnapshot } from "./snapshot";
import { chartStorage } from "./storage";
import { clearHistory, defaultSnapshot, useChartStore } from "./store";
import type { ChartSnapshot } from "./types";

/**
 * "My Charts": every chart kept in this browser, each named by its title.
 *
 * The chart open in the editor lives in the chart store (lib/store.ts) as
 * it always has; its entry here is kept in step with it (saveOpenChart), so
 * editing never needs a Save. Switching charts saves the open one, loads
 * the other, and starts its undo history afresh.
 */
export interface SavedChart {
  id: string;
  /** When it last changed, for ordering the list */
  updatedAt: number;
  chart: ChartSnapshot;
}

interface LibraryState {
  charts: SavedChart[];
  /** The entry open in the editor */
  current: string | null;
}

/**
 * New Chart and Duplicate stop here, until one is deleted; nothing is ever
 * deleted for you. A shared link still opens past it: you chose to open it.
 */
export const MAX_CHARTS = 100;

const STORAGE_KEY = "hand-drawn-charts-library";

const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

/** Reads saved entries leniently: a broken one is dropped, not fatal */
function readCharts(input: unknown): SavedChart[] {
  if (!Array.isArray(input)) return [];
  return input.slice(0, MAX_CHARTS).flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const e = item as Record<string, unknown>;
    const chart = sanitizeSnapshot(e.chart, defaultSnapshot);
    if (typeof e.id !== "string" || !chart) return [];
    const updatedAt =
      typeof e.updatedAt === "number" && Number.isFinite(e.updatedAt)
        ? e.updatedAt
        : 0;
    return [{ id: e.id, updatedAt, chart }];
  });
}

export const useLibrary = create<LibraryState>()(
  persist((): LibraryState => ({ charts: [], current: null }), {
    name: STORAGE_KEY,
    version: 1,
    skipHydration: true,
    storage: createJSONStorage(chartStorage),
    merge: (persisted, current) => {
      const p = (persisted ?? {}) as Record<string, unknown>;
      const charts = readCharts(p.charts);
      const open = charts.find((c) => c.id === p.current);
      return { ...current, charts, current: open ? open.id : null };
    },
  })
);

/** Whether two snapshots hold the same values (the store shares unchanged ones) */
const same = (a: ChartSnapshot, b: ChartSnapshot) =>
  (Object.keys(a) as (keyof ChartSnapshot)[]).every((k) => a[k] === b[k]);

/** Writes the editor's chart back to its entry, if it changed */
export function saveOpenChart() {
  const { charts, current } = useLibrary.getState();
  if (!current) return;
  const chart = pickSnapshot(useChartStore.getState());
  const entry = charts.find((c) => c.id === current);
  if (!entry || same(entry.chart, chart)) return;
  useLibrary.setState({
    charts: charts.map((c) =>
      c.id === current ? { ...c, chart, updatedAt: Date.now() } : c
    ),
  });
}

function load(entry: SavedChart) {
  useChartStore.getState().loadSnapshot(entry.chart);
  // Undo stays within a chart: it never steps back into another one
  clearHistory();
  useLibrary.setState({ current: entry.id });
}

export function openChart(id: string) {
  const { charts, current } = useLibrary.getState();
  if (id === current) return;
  const entry = charts.find((c) => c.id === id);
  if (!entry) return;
  saveOpenChart();
  load(entry);
}

/** Whether New Chart and Duplicate have room */
export const hasRoom = (charts: SavedChart[]) => charts.length < MAX_CHARTS;

/**
 * Files `chart` as a new entry and opens it; the chart that was open is
 * kept. Returns the id of the chart that was open, or undefined when My
 * Charts is full (nothing is deleted to make room).
 */
export function newChart(chart: ChartSnapshot = defaultSnapshot) {
  if (!hasRoom(useLibrary.getState().charts)) return undefined;
  return addChart(chart);
}

function addChart(chart: ChartSnapshot) {
  saveOpenChart();
  const { charts, current } = useLibrary.getState();
  const entry: SavedChart = { id: newId(), updatedAt: Date.now(), chart };
  useLibrary.setState({ charts: [entry, ...charts] });
  load(entry);
  return current;
}

/**
 * Opens a chart from a share link: as a new entry, even past the limit (the
 * person chose to open it), unless an entry already holds exactly this
 * chart, as when the same link is opened twice. Returns the id of the chart
 * that was open.
 */
export function openSharedChart(chart: ChartSnapshot) {
  const { charts, current } = useLibrary.getState();
  const json = JSON.stringify(chart);
  const same = charts.find((c) => JSON.stringify(c.chart) === json);
  if (same) {
    openChart(same.id);
    return same.id === current ? null : current;
  }
  return addChart(chart);
}

export function duplicateChart(id: string) {
  if (!hasRoom(useLibrary.getState().charts)) return;
  saveOpenChart();
  const entry = useLibrary.getState().charts.find((c) => c.id === id);
  if (!entry) return;
  const title = entry.chart.title.trim();
  newChart({ ...entry.chart, title: title ? `${title} (copy)` : "" });
}

/** Deletes a chart; deleting the open one opens the next most recent */
export function deleteChart(id: string) {
  const { charts, current } = useLibrary.getState();
  const rest = charts.filter((c) => c.id !== id);
  if (id !== current) {
    useLibrary.setState({ charts: rest });
    return;
  }
  const next = [...rest].sort((a, b) => b.updatedAt - a.updatedAt)[0];
  if (next) {
    useLibrary.setState({ charts: rest });
    load(next);
  } else {
    // The last one: start afresh rather than leave nothing open
    const fresh: SavedChart = {
      id: newId(),
      updatedAt: Date.now(),
      chart: defaultSnapshot,
    };
    useLibrary.setState({ charts: [fresh] });
    load(fresh);
  }
}

/**
 * Loads the saved list, after the chart store has loaded the open chart.
 * A browser that kept one chart before there was a list gets it filed as
 * the first entry; otherwise the open chart's entry catches up with any
 * edit made since its last save.
 */
export async function hydrateLibrary() {
  await useLibrary.persist.rehydrate();
  const { charts, current } = useLibrary.getState();
  if (current && charts.some((c) => c.id === current)) {
    saveOpenChart();
    return;
  }
  const entry: SavedChart = {
    id: newId(),
    updatedAt: Date.now(),
    chart: pickSnapshot(useChartStore.getState()),
  };
  useLibrary.setState({ charts: [entry, ...charts], current: entry.id });
}
