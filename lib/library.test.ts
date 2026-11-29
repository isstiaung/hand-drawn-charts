// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  MAX_CHARTS,
  deleteChart,
  duplicateChart,
  hydrateLibrary,
  newChart,
  openChart,
  openSharedChart,
  saveOpenChart,
  useLibrary,
} from "./library";
import { clearHistory, defaultSnapshot, undo, useChartStore } from "./store";

const LIBRARY_KEY = "hand-drawn-charts-library";
const state = () => useLibrary.getState();
const open = () => state().charts.find((c) => c.id === state().current)!;
const titles = () => state().charts.map((c) => c.chart.title);

beforeEach(async () => {
  localStorage.clear();
  useChartStore.getState().resetToDefaults();
  clearHistory();
  useLibrary.setState({ charts: [], current: null });
});

describe("My Charts", () => {
  it("files the chart a browser already had as its first entry", async () => {
    useChartStore.getState().setTitle("Kept from before");
    await hydrateLibrary();
    expect(titles()).toEqual(["Kept from before"]);
    expect(state().current).toBe(state().charts[0].id);
  });

  it("keeps the open chart's entry in step with the editor", async () => {
    await hydrateLibrary();
    const before = open().updatedAt;
    saveOpenChart();
    // Nothing changed: nothing written
    expect(open().updatedAt).toBe(before);
    useChartStore.getState().setTitle("Edited");
    saveOpenChart();
    expect(open().chart.title).toBe("Edited");
  });

  it("opens a new chart without losing the one that was open", async () => {
    await hydrateLibrary();
    useChartStore.getState().setTitle("First");
    const first = state().current;
    expect(newChart()).toBe(first);
    expect(useChartStore.getState().title).toBe(defaultSnapshot.title);
    expect(titles()).toContain("First");
    openChart(first!);
    expect(useChartStore.getState().title).toBe("First");
  });

  it("starts each chart's undo afresh, so undo never crosses charts", async () => {
    await hydrateLibrary();
    useChartStore.getState().setTitle("First");
    newChart();
    undo();
    expect(useChartStore.getState().title).toBe(defaultSnapshot.title);
  });

  it("duplicates a chart as a copy, and opens it", async () => {
    await hydrateLibrary();
    useChartStore.getState().setTitle("Plan");
    duplicateChart(state().current!);
    expect(useChartStore.getState().title).toBe("Plan (copy)");
    expect(titles().sort()).toEqual(["Plan", "Plan (copy)"]);
  });

  it("opens the next most recent when the open chart is deleted", async () => {
    await hydrateLibrary();
    useChartStore.getState().setTitle("Older");
    saveOpenChart();
    newChart({ ...defaultSnapshot, title: "Newer" });
    deleteChart(state().current!);
    expect(useChartStore.getState().title).toBe("Older");
    // Deleting the last one starts afresh
    deleteChart(state().current!);
    expect(state().charts).toHaveLength(1);
    expect(useChartStore.getState().title).toBe(defaultSnapshot.title);
  });

  it("never deletes a chart to make room: New and Duplicate stop at the limit", async () => {
    await hydrateLibrary();
    useLibrary.setState({
      charts: Array.from({ length: MAX_CHARTS }, (_, i) => ({
        id: `c${i}`,
        updatedAt: 1000 + i,
        chart: { ...defaultSnapshot, title: `Chart ${i}` },
      })),
      current: "c0",
    });
    expect(newChart()).toBeUndefined();
    duplicateChart("c0");
    expect(state().charts).toHaveLength(MAX_CHARTS);
    expect(state().current).toBe("c0");
    // A shared link still opens, past the limit, and nothing is deleted
    openSharedChart({ ...defaultSnapshot, title: "Shared" });
    expect(state().charts).toHaveLength(MAX_CHARTS + 1);
    expect(useChartStore.getState().title).toBe("Shared");
  });

  it("reopens the chart a share link made, rather than adding it again", async () => {
    await hydrateLibrary();
    const shared = { ...defaultSnapshot, title: "Shared" };
    const before = openSharedChart(shared);
    openChart(before!);
    openSharedChart(shared);
    expect(titles().filter((t) => t === "Shared")).toHaveLength(1);
    expect(useChartStore.getState().title).toBe("Shared");
  });

  it("reads a damaged save leniently, dropping only what's broken", async () => {
    localStorage.setItem(
      LIBRARY_KEY,
      JSON.stringify({
        state: {
          charts: [
            {
              id: "ok",
              updatedAt: 5,
              chart: { ...defaultSnapshot, title: "Fine" },
            },
            { id: 7, chart: defaultSnapshot },
            { id: "no-data", chart: { title: "x" } },
            "junk",
          ],
          current: "missing",
        },
        version: 1,
      })
    );
    await hydrateLibrary();
    // The good one is kept, and the open chart is filed too
    expect(titles()).toContain("Fine");
    expect(state().charts).toHaveLength(2);
    expect(open().chart.title).toBe(useChartStore.getState().title);
  });
});
