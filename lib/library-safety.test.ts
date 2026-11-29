// @vitest-environment jsdom
// Ways a saved chart could be lost, each found by an adversarial review:
// a shared link past the limit, storage filling up, two tabs at once.
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  MAX_CHARTS,
  hydrateLibrary,
  newChart,
  openSharedChart,
  saveOpenChart,
  useLibrary,
} from "./library";
import { useStorageStatus } from "./storage";
import {
  clearHistory,
  defaultSnapshot,
  hydrateChartStore,
  useChartStore,
} from "./store";

const LIBRARY_KEY = "hand-drawn-charts-library";
const CHART_KEY = "hand-drawn-charts-storage";
const state = () => useLibrary.getState();
const titles = () => state().charts.map((c) => c.chart.title);

/** What a reload does: memory is gone, localStorage stays, both stores load */
async function reload() {
  const saved = { ...localStorage };
  useChartStore.getState().resetToDefaults();
  clearHistory();
  useLibrary.setState({ charts: [], current: null });
  localStorage.clear();
  for (const [k, v] of Object.entries(saved)) localStorage.setItem(k, v);
  await hydrateChartStore();
  await hydrateLibrary();
}

/** The library has outgrown the quota; the small chart save still fits */
function failLibraryWrites() {
  const setItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key: string, value: string) {
    if (key === LIBRARY_KEY) {
      throw new DOMException("full", "QuotaExceededError");
    }
    return setItem.call(this, key, value);
  };
  return () => {
    Storage.prototype.setItem = setItem;
  };
}

beforeEach(async () => {
  vi.useRealTimers();
  localStorage.clear();
  useChartStore.getState().resetToDefaults();
  clearHistory();
  useLibrary.setState({ charts: [], current: null });
  localStorage.clear();
  useStorageStatus.setState({ status: "saving" });
});

describe("My Charts never loses a chart", () => {
  it("a shared link past 100 charts doesn't cost a chart on reload", async () => {
    await hydrateLibrary();
    useChartStore.getState().setTitle("Oldest, mine");
    saveOpenChart();
    while (state().charts.length < MAX_CHARTS) {
      newChart({ ...defaultSnapshot, title: `n${state().charts.length}` });
    }
    expect(newChart()).toBeUndefined(); // full, as designed
    openSharedChart({ ...defaultSnapshot, title: "Shared" });
    expect(state().charts).toHaveLength(MAX_CHARTS + 1);
    expect(titles()).toContain("Oldest, mine");
    await reload();
    // Nothing is ever deleted for you
    expect(titles()).toContain("Oldest, mine");
    expect(state().charts).toHaveLength(MAX_CHARTS + 1);
  });

  it("a reload alone doesn't mark the open chart as edited", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    await hydrateLibrary();
    useChartStore.getState().setTitle("Old one");
    saveOpenChart();
    vi.setSystemTime(new Date("2026-01-02T00:00:00Z"));
    newChart({ ...defaultSnapshot, title: "Newer" });
    const before = state().charts.map((c) => [c.chart.title, c.updatedAt]);
    vi.setSystemTime(new Date("2026-03-01T00:00:00Z"));
    await reload();
    expect(state().charts.map((c) => [c.chart.title, c.updatedAt])).toEqual(
      before
    );
  });

  it("a library write that fails (storage full) doesn't cost a saved chart on reload", async () => {
    await hydrateLibrary();
    useChartStore.getState().setTitle("Precious");
    useChartStore.getState().setCellValue(0, 0, 777);
    saveOpenChart();
    expect(localStorage.getItem(LIBRARY_KEY)).toContain("Precious");
    const restore = failLibraryWrites();
    try {
      newChart(); // the sample chart, as "+ New Chart" does
      useChartStore.getState().setTitle("Scratch");
      saveOpenChart();
    } finally {
      restore();
    }
    await reload();
    // "Precious" was saved before storage filled up; it must still be there
    expect(titles()).toContain("Precious");
  });

  it("the unsaved warning stays while the library can't be written", async () => {
    await hydrateLibrary();
    const restore = failLibraryWrites();
    try {
      useChartStore.getState().setTitle("a");
      saveOpenChart(); // library write fails
      expect(useStorageStatus.getState().status).toBe("unsaved");
      useChartStore.getState().setTitle("ab"); // chart write succeeds
      // My Charts still isn't saved, so the warning must not clear
      expect(useStorageStatus.getState().status).toBe("unsaved");
    } finally {
      restore();
    }
  });

  it("an autosave in this tab doesn't delete a chart another tab made", async () => {
    await hydrateLibrary();
    useChartStore.getState().setTitle("Tab A's chart");
    saveOpenChart();
    // Tab B (same origin) makes a new chart: it writes both keys
    const lib = JSON.parse(localStorage.getItem(LIBRARY_KEY)!);
    const b = {
      id: "tab-b-chart",
      updatedAt: Date.now(),
      chart: { ...defaultSnapshot, title: "Tab B's chart" },
    };
    lib.state.charts.unshift(b);
    lib.state.current = b.id;
    localStorage.setItem(LIBRARY_KEY, JSON.stringify(lib));
    localStorage.setItem(
      CHART_KEY,
      JSON.stringify({ state: b.chart, version: 1 })
    );
    // Tab A autosaves an edit: the whole library, as tab A knows it
    useChartStore.getState().setXLabel("edited in A");
    saveOpenChart();
    expect(localStorage.getItem(LIBRARY_KEY)).toContain("Tab B's chart");
  });
});
