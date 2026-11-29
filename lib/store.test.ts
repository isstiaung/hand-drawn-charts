// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from "vitest";
import {
  clearHistory,
  defaultSnapshot,
  editSignature,
  hydrateChartStore,
  redo,
  undo,
  useChartStore,
} from "./store";

const STORAGE_KEY = "hand-drawn-charts-storage";

describe("chart store", () => {
  beforeEach(() => {
    useChartStore.getState().resetToDefaults();
    clearHistory();
  });

  it("addSeries appends a name and pads every row with 0", () => {
    const { addSeries } = useChartStore.getState();
    const before = useChartStore.getState();
    addSeries();
    const after = useChartStore.getState();

    expect(after.seriesNames).toHaveLength(before.seriesNames.length + 1);
    for (const row of after.rows) {
      expect(row.values).toHaveLength(after.seriesNames.length);
      expect(row.values[row.values.length - 1]).toBe(0);
    }
  });

  it("deleteSeries removes the name and that column from every row", () => {
    useChartStore.getState().deleteSeries(0);
    const state = useChartStore.getState();

    expect(state.seriesNames).toEqual(["Reality"]);
    for (const row of state.rows) {
      expect(row.values).toHaveLength(1);
    }
  });

  it("addRow appends a row sized to the current series count", () => {
    const { addRow } = useChartStore.getState();
    addRow();
    const state = useChartStore.getState();
    const lastRow = state.rows[state.rows.length - 1];

    expect(lastRow.values).toEqual(new Array(state.seriesNames.length).fill(0));
  });

  it("setCellValue updates only the targeted cell", () => {
    useChartStore.getState().setCellValue(1, 1, 99);
    const state = useChartStore.getState();

    expect(state.rows[1].values[1]).toBe(99);
    expect(state.rows[0].values).toEqual([10, 20]);
  });

  it("importCsvData replaces series and rows", () => {
    useChartStore.getState().importCsvData(["A", "B"], ["S1"], [[1], [2]]);
    const state = useChartStore.getState();

    expect(state.seriesNames).toEqual(["S1"]);
    expect(state.rows).toEqual([
      { label: "A", values: [1] },
      { label: "B", values: [2] },
    ]);
  });

  it("importCsvData pads rows with missing data to the series count", () => {
    useChartStore.getState().importCsvData(["A", "B"], ["S1", "S2"], [[1]]);
    const { rows } = useChartStore.getState();
    expect(rows[0].values).toEqual([1, null]);
    expect(rows[1].values).toEqual([null, null]);
  });

  it("setCellValue clamps values that would overflow the axis", () => {
    useChartStore.getState().setCellValue(0, 0, 1e300);
    expect(useChartStore.getState().rows[0].values[0]).toBe(1e15);
  });

  it("regenerateSeed produces a positive seed", () => {
    useChartStore.getState().regenerateSeed();
    expect(useChartStore.getState().seed).toBeGreaterThan(0);
  });

  it("resetToDefaults restores the sample data", () => {
    useChartStore.getState().setTitle("Changed");
    useChartStore.getState().deleteRow(0);
    useChartStore.getState().resetToDefaults();
    const state = useChartStore.getState();

    expect(state.title).toBe("Title");
    expect(state.rows).toHaveLength(4);
  });
});

describe("undo history", () => {
  beforeEach(() => {
    useChartStore.getState().resetToDefaults();
    clearHistory();
  });

  it("undoes and redoes a change", () => {
    useChartStore.getState().setChartType("line");
    undo();
    expect(useChartStore.getState().chartType).toBe("grouped-bar");
    redo();
    expect(useChartStore.getState().chartType).toBe("line");
  });

  it("collapses a burst of edits to one cell into a single step", () => {
    const { setCellValue } = useChartStore.getState();
    setCellValue(0, 0, 1);
    setCellValue(0, 0, 12);
    setCellValue(0, 0, 123);
    undo();
    expect(useChartStore.getState().rows[0].values[0]).toBe(10);
  });

  it("keeps edits to different cells as separate steps", () => {
    const { setCellValue } = useChartStore.getState();
    setCellValue(0, 0, 1);
    setCellValue(1, 0, 2);
    undo();
    const { rows } = useChartStore.getState();
    expect(rows[0].values[0]).toBe(1);
    expect(rows[1].values[0]).toBe(20);
  });

  it("never merges structural changes", () => {
    const { addRow } = useChartStore.getState();
    addRow();
    addRow();
    undo();
    expect(useChartStore.getState().rows).toHaveLength(5);
  });

  it("starts a new step for the same field after an undo", () => {
    const { setTitle } = useChartStore.getState();
    setTitle("A");
    undo();
    setTitle("B");
    undo();
    expect(useChartStore.getState().title).toBe("Title");
  });

  it("makes reset undoable", () => {
    useChartStore.getState().setTitle("Mine");
    useChartStore.getState().resetToDefaults();
    undo();
    expect(useChartStore.getState().title).toBe("Mine");
  });
});

describe("editSignature", () => {
  it("names single-field text and slider edits", () => {
    expect(
      editSignature(defaultSnapshot, { ...defaultSnapshot, title: "x" })
    ).toBe("title");
    expect(
      editSignature(defaultSnapshot, { ...defaultSnapshot, roughness: 2 })
    ).toBe("roughness");
  });

  it("returns null for discrete choices", () => {
    expect(
      editSignature(defaultSnapshot, { ...defaultSnapshot, seed: 7 })
    ).toBeNull();
    expect(
      editSignature(defaultSnapshot, { ...defaultSnapshot, chartType: "line" })
    ).toBeNull();
  });
});

describe("persistence", () => {
  beforeEach(() => {
    localStorage.clear();
    useChartStore.getState().resetToDefaults();
  });

  it("loads an unversioned save from before history existed", async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        state: { ...defaultSnapshot, title: "Old save" },
        version: 0,
      })
    );
    await hydrateChartStore();
    expect(useChartStore.getState().title).toBe("Old save");
    expect(useChartStore.temporal.getState().pastStates).toHaveLength(0);
  });

  it("repairs a corrupted save instead of crashing", async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        state: {
          ...defaultSnapshot,
          seriesNames: ["A", "B"],
          rows: [{ label: "x", values: [1] }],
          chartType: "pie",
        },
        version: 1,
      })
    );
    await hydrateChartStore();
    const state = useChartStore.getState();
    expect(state.rows).toEqual([{ label: "x", values: [1, null] }]);
    expect(state.chartType).toBe("grouped-bar");
  });

  it("keeps the defaults when the save is unusable", async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ state: { rows: "nope" }, version: 1 })
    );
    await hydrateChartStore();
    expect(useChartStore.getState().rows).toEqual(defaultSnapshot.rows);
  });
});

describe("notes and targets in the store", () => {
  beforeEach(() => {
    useChartStore.getState().resetToDefaults();
    clearHistory();
  });

  const notes = () => useChartStore.getState().notes;

  it("keeps notes on their rows and series as others are deleted", () => {
    const s = useChartStore.getState();
    s.addNote();
    s.addNote();
    s.addNote();
    s.updateNote(0, { row: 0, series: 0, text: "first row" });
    s.updateNote(1, { row: 2, series: 1, text: "third row" });
    s.updateNote(2, { row: 1, series: 1, text: "second row" });
    s.deleteRow(1);
    // The note on the deleted row goes; the one below moves up with its row
    expect(notes().map((n) => [n.row, n.text])).toEqual([
      [0, "first row"],
      [1, "third row"],
    ]);
    s.deleteSeries(0);
    expect(notes().map((n) => [n.series, n.text])).toEqual([[0, "third row"]]);
  });

  it("clears notes when new data is imported", () => {
    useChartStore.getState().addNote();
    useChartStore.getState().importCsvData(["a"], ["s"], [[1]]);
    expect(notes()).toEqual([]);
  });

  it("undoes typing a note's text, or a target, as one step", () => {
    const s = useChartStore.getState();
    s.addNote();
    for (const text of ["o", "oh", "oh no"]) s.updateNote(0, { text });
    undo();
    expect(notes()[0].text).toBe("Look here");
    for (const value of [5, 52]) {
      s.setTarget({ value, label: "", as: "level" });
    }
    undo();
    expect(useChartStore.getState().target).toBeNull();
  });

  it("clamps a target like a cell, so the axis can reach it", () => {
    useChartStore.getState().setTarget({ value: 1e16, label: "", as: "level" });
    expect(useChartStore.getState().target?.value).toBe(1e15);
  });

  it("makes moving a note its own undo step", () => {
    const s = useChartStore.getState();
    s.addNote();
    s.updateNote(0, { text: "here" });
    s.updateNote(0, { row: 2 });
    undo();
    expect(notes()[0]).toMatchObject({ row: 0, text: "here" });
  });
});

describe("fixes from the second review", () => {
  beforeEach(() => {
    useChartStore.getState().resetToDefaults();
    clearHistory();
  });
  const past = () => useChartStore.temporal.getState().pastStates.length;
  const future = () => useChartStore.temporal.getState().futureStates.length;

  it("records no undo step for a write that changes nothing, and keeps redo", () => {
    useChartStore.getState().setTarget(null);
    expect(past()).toBe(0);
    useChartStore.getState().setChartType("line");
    undo();
    expect(future()).toBe(1);
    useChartStore.getState().setTarget(null);
    expect(future()).toBe(1);
  });

  it("groups typing a target, but removing or reshaping it stands alone", () => {
    const s = useChartStore.getState();
    s.setTarget({ value: 5, label: "", as: "level" });
    s.setTarget({ value: 52, label: "", as: "level" });
    s.setTarget({ value: 52, label: "", as: "pace" });
    s.setTarget(null);
    undo();
    expect(useChartStore.getState().target?.as).toBe("pace");
    undo();
    expect(useChartStore.getState().target).toEqual({
      value: 52,
      label: "",
      as: "level",
    });
    undo();
    expect(useChartStore.getState().target).toBeNull();
  });

  it("stops adding notes at the renderer's limit", () => {
    for (let i = 0; i < 51; i++) useChartStore.getState().addNote();
    expect(useChartStore.getState().notes).toHaveLength(50);
  });
});
