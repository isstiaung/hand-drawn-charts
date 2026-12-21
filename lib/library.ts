import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { LIMITS, pickSnapshot, sanitizeSnapshot } from "./snapshot";
import { EXAMPLES } from "./examples";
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

export const LIBRARY_STORAGE_KEY = "hand-drawn-charts-library";
const STORAGE_KEY = LIBRARY_STORAGE_KEY;

const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

/** Reads saved entries leniently: a broken one is dropped, not fatal */
function readCharts(input: unknown): SavedChart[] {
  if (!Array.isArray(input)) return [];
  // No cap here: the limit only stops New and Duplicate (hasRoom)
  return input.flatMap((item) => {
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
    // Only the list: which chart is open is each tab's own (the chart store
    // remembers it as libraryId), so two tabs never fight over it
    partialize: (state) => ({ charts: state.charts }),
    merge: (persisted, current) => ({
      ...current,
      charts: readCharts((persisted as { charts?: unknown } | null)?.charts),
    }),
  })
);

/**
 * The list as it's stored right now: another tab may have added, changed
 * or deleted a chart since this one read it. Falls back to this tab's copy
 * when storage can't be read.
 */
function latest(): SavedChart[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) return readCharts(JSON.parse(raw)?.state?.charts);
  } catch {
    // Blocked or unreadable: this tab's copy is all there is
  }
  return useLibrary.getState().charts;
}

/**
 * Picks up another tab's changes to the list, keeping this tab's open
 * chart. Only an actual difference is set, so tabs don't echo each other.
 */
export function syncFromStorage() {
  const charts = latest();
  if (JSON.stringify(charts) !== JSON.stringify(useLibrary.getState().charts)) {
    useLibrary.setState({ charts });
  }
}

/** Whether two snapshots hold the same chart (by value: reloads parse anew) */
const same = (a: ChartSnapshot, b: ChartSnapshot) =>
  JSON.stringify(a) === JSON.stringify(b);

/**
 * Writes the editor's chart back to its entry, if it changed, into the list
 * as stored now (so another tab's charts survive). An entry another tab
 * deleted while this one had it open is filed again.
 */
export function saveOpenChart() {
  const { current } = useLibrary.getState();
  if (!current) return;
  const chart = pickSnapshot(useChartStore.getState());
  const charts = latest();
  const entry = charts.find((c) => c.id === current);
  if (entry && same(entry.chart, chart)) {
    if (charts !== useLibrary.getState().charts) syncFromStorage();
    return;
  }
  const saved = { id: current, updatedAt: Date.now(), chart };
  useLibrary.setState({
    charts: entry
      ? charts.map((c) => (c.id === current ? saved : c))
      : [saved, ...charts],
  });
}

function load(entry: SavedChart) {
  useChartStore.getState().loadSnapshot(entry.chart);
  useChartStore.setState({ libraryId: entry.id });
  // Undo stays within a chart: it never steps back into another one
  clearHistory();
  useLibrary.setState({ current: entry.id });
}

export function openChart(id: string) {
  if (id === useLibrary.getState().current) return;
  saveOpenChart();
  const entry = latest().find((c) => c.id === id);
  if (!entry) return;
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
  if (!hasRoom(latest())) return undefined;
  return addChart(chart);
}

function addChart(chart: ChartSnapshot) {
  saveOpenChart();
  const { current } = useLibrary.getState();
  const entry: SavedChart = { id: newId(), updatedAt: Date.now(), chart };
  useLibrary.setState({ charts: [entry, ...latest()] });
  load(entry);
  return current;
}

/**
 * Opens a chart from a share link: as a new entry, even past the limit (the
 * person chose to open it), unless an entry already holds exactly this
 * chart, as when the same link is opened twice. Returns the chart that was
 * open before, or null when nothing was switched (it was already open).
 */
export function openSharedChart(chart: ChartSnapshot): string | null {
  const { current } = useLibrary.getState();
  const existing = latest().find((c) => same(c.chart, chart));
  if (existing) {
    if (existing.id === current) return null;
    openChart(existing.id);
    return current;
  }
  return addChart(chart);
}

export function duplicateChart(id: string) {
  if (!hasRoom(latest())) return;
  saveOpenChart();
  const entry = latest().find((c) => c.id === id);
  if (!entry) return;
  const title = entry.chart.title.trim();
  const copy = " (copy)";
  newChart({
    ...entry.chart,
    title: title ? title.slice(0, LIMITS.textLength - copy.length) + copy : "",
  });
}

/** Deletes a chart; deleting the open one opens the next most recent */
export function deleteChart(id: string) {
  const { current } = useLibrary.getState();
  if (id !== current) saveOpenChart();
  const rest = latest().filter((c) => c.id !== id);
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
 *
 * The chart store remembers which entry it is (libraryId). When that entry
 * is in the list, it catches up with any edit made since its last save.
 * When it isn't (a browser from before the list, or a new chart whose
 * filing failed with storage full), the chart is filed as its own entry,
 * or matched to one holding exactly it, and never written over another.
 */
export async function hydrateLibrary() {
  await useLibrary.persist.rehydrate();
  syncBackedUp();
  const charts = latest();
  const { libraryId } = useChartStore.getState();
  const chart = pickSnapshot(useChartStore.getState());
  const own = libraryId ? charts.find((c) => c.id === libraryId) : undefined;
  if (own) {
    useLibrary.setState({ charts, current: own.id });
    saveOpenChart();
    return;
  }
  const match = charts.find((c) => same(c.chart, chart));
  const entry: SavedChart = match ?? {
    id: newId(),
    updatedAt: Date.now(),
    chart,
  };
  useLibrary.setState({
    charts: match ? charts : [entry, ...charts],
    current: entry.id,
  });
  useChartStore.setState({ libraryId: entry.id });
}

/** When this browser last wrote a backup file, kept beside the list */
export const BACKED_UP_STORAGE_KEY = "hand-drawn-charts-backed-up";

/** A week: about how long Safari keeps a site's storage while it's not visited */
export const BACKUP_STALE_MS = 7 * 24 * 60 * 60 * 1000;

function readBackedUpAt(): number | null {
  try {
    const at = Number(window.localStorage.getItem(BACKED_UP_STORAGE_KEY));
    return Number.isFinite(at) && at > 0 ? at : null;
  } catch {
    return null;
  }
}

/** When the charts were last backed up from this browser, if ever */
export const useBackedUp = create<{ at: number | null }>(() => ({
  at: null,
}));

/** Reads when the last backup was (on load, and when another tab makes one) */
export function syncBackedUp() {
  useBackedUp.setState({ at: readBackedUpAt() });
}

/** Records a backup made now */
export function markBackedUp(at = Date.now()) {
  try {
    window.localStorage.setItem(BACKED_UP_STORAGE_KEY, String(at));
  } catch {
    // Not kept: the reminder shows again next visit, which is the safe side
  }
  useBackedUp.setState({ at });
}

/**
 * Whether My Charts should remind the person to back up: a chart of
 * theirs (not an untouched sample or example) has never been backed up, or has
 * changed since a backup that's now a week old.
 */
export function needsBackup(
  charts: SavedChart[],
  backedUpAt: number | null,
  now = Date.now()
): boolean {
  const theirs = charts.filter(
    (c) => ![defaultSnapshot, ...EXAMPLES].some((ours) => same(c.chart, ours))
  );
  if (theirs.length === 0) return false;
  if (backedUpAt === null) return true;
  return (
    now - backedUpAt >= BACKUP_STALE_MS &&
    theirs.some((c) => c.updatedAt > backedUpAt)
  );
}

/** What a My Charts backup file says it is */
export const BACKUP_KIND = "hand-drawn-charts/my-charts";
const BACKUP_VERSION = 1;

/**
 * Every chart in My Charts as a backup file's text: the durable copy, since
 * the list itself lives only in this browser (Safari, for one, may clear a
 * site's storage after a week away).
 */
export function backupJson(): string {
  saveOpenChart();
  const backup = {
    kind: BACKUP_KIND,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    charts: latest(),
  };
  return `${JSON.stringify(backup, null, 2)}\n`;
}

/**
 * Adds a backup's charts to My Charts. Nothing is overwritten or deleted:
 * a chart already here (the same chart, by value) is skipped, and one whose
 * id clashes with a different chart gets a new id. Like a shared link, a
 * restore may go past the limit: the person chose these charts. Throws a
 * clear Error for a file it can't read.
 */
export function restoreBackup(text: string): {
  added: number;
  already: number;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("That file isn't a My Charts backup (it isn't JSON).");
  }
  const backup = (parsed ?? {}) as Record<string, unknown>;
  if (backup.kind !== BACKUP_KIND || !Array.isArray(backup.charts)) {
    throw new Error("That file isn't a My Charts backup.");
  }
  if (typeof backup.version !== "number" || backup.version > BACKUP_VERSION) {
    throw new Error(
      "That backup is from a newer Hand Drawn Charts: reload the page and try again."
    );
  }
  const merged = [...latest()];
  const ids = new Set(merged.map((c) => c.id));
  let added = 0;
  let already = 0;
  for (const entry of readCharts(backup.charts)) {
    if (merged.some((c) => same(c.chart, entry.chart))) {
      already++;
      continue;
    }
    const id = ids.has(entry.id) ? newId() : entry.id;
    ids.add(id);
    merged.push({ ...entry, id });
    added++;
  }
  if (added) useLibrary.setState({ charts: merged });
  return { added, already };
}
