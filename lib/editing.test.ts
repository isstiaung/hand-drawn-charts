// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { toBlogFigure } from "./blogFigure";
import { renderChart } from "./chart";
import { EXAMPLES } from "./examples";
import { needsBackup } from "./library";
import {
  LIMITS,
  axisBlocker,
  chartExtras,
  pickSnapshot,
  sanitizeSnapshot,
} from "./snapshot";
import { clearHistory, defaultSnapshot, undo, useChartStore } from "./store";

const s = () => useChartStore.getState();
const labels = () => s().rows.map((r) => r.label);
const reloaded = () =>
  sanitizeSnapshot(
    JSON.parse(JSON.stringify(pickSnapshot(s()))),
    defaultSnapshot
  );

beforeEach(() => {
  s().resetToDefaults();
  clearHistory();
});

describe("the editor's limits", () => {
  it("stops where a reload would cut, so nothing is lost by one", () => {
    const long = "x".repeat(LIMITS.textLength + 50);
    for (let i = 0; i < LIMITS.series + 3; i++) s().addSeries();
    for (let i = 0; i < LIMITS.rows + 3; i++) s().addRow();
    s().setTitle(long);
    s().setXLabel(long);
    s().setYLabel(long);
    s().setSeriesName(0, long);
    s().setRowLabel(0, long);
    s().setRowTrack(0, long);
    s().setTarget({ value: 1e20, label: long, as: "level" });
    s().addNote();
    s().updateNote(0, { text: long });
    s().setUnit(long);
    s().setAxisEnd("max", 1e20);
    s().setColor({ kind: "row", index: 0 }, "muted");
    expect(s().rows).toHaveLength(LIMITS.rows);
    expect(s().seriesNames).toHaveLength(LIMITS.series);
    expect(s().rows[0].values).toHaveLength(LIMITS.series);
    // As JSON: My Charts compares charts that way, field order and all
    expect(JSON.stringify(reloaded())).toBe(JSON.stringify(pickSnapshot(s())));
  });
});

describe("moving and sorting rows", () => {
  it("moves a row, its note and its colour together, in one undo step", () => {
    s().addNote();
    s().updateNote(0, { row: 3 });
    s().setColor({ kind: "row", index: 3 }, 2);
    s().moveRow(3, 0);
    expect(labels()).toEqual(["Test", "Alan", "Chris", "Sai"]);
    expect(s().notes[0].row).toBe(0);
    expect(s().rows[0].color).toBe(2);
    undo();
    expect(labels()).toEqual(["Alan", "Chris", "Sai", "Test"]);
    expect(s().notes[0].row).toBe(3);
  });

  it("is a step of its own right after typing in a label", () => {
    s().setRowLabel(0, "Zed");
    s().moveRow(0, 1);
    undo();
    expect(labels()).toEqual(["Zed", "Chris", "Sai", "Test"]);
  });

  it("does nothing, and adds no undo step, for no move at all", () => {
    s().moveRow(1, 1);
    s().moveRow(0, 9);
    s().sortRows(0, false);
    expect(useChartStore.temporal.getState().pastStates).toHaveLength(0);
  });

  it("sorts", () => {
    s().sortRows(1, true);
    expect(labels()).toEqual(["Test", "Sai", "Chris", "Alan"]);
  });
});

describe("colours", () => {
  it("highlights one series, keeping its colour, and resets", () => {
    s().setColor({ kind: "series", index: 1 }, 4);
    s().highlight({ kind: "series", index: 1 });
    expect(s().seriesColors).toEqual(["muted", 4]);
    s().highlight({ kind: "series", index: 0 });
    expect(s().seriesColors).toEqual([null, "muted"]);
    s().resetColors();
    expect(s().seriesColors).toEqual([null, null]);
  });

  it("follow their series as others come and go", () => {
    s().setColor({ kind: "series", index: 1 }, 4);
    s().addSeries();
    expect(s().seriesColors).toEqual([null, 4, null]);
    s().deleteSeries(0);
    expect(s().seriesColors).toEqual([4, null]);
  });

  it("stay with a series of the same name when data's imported again", () => {
    s().setColor({ kind: "series", index: 1 }, 4);
    s().importCsvData(["a"], ["New", "Reality"], [[1, 2]]);
    expect(s().seriesColors).toEqual([null, 4]);
  });

  it("are drawn only where the chart takes them", () => {
    s().setColor({ kind: "row", index: 0 }, "muted");
    s().setColor({ kind: "series", index: 0 }, 3);
    const figure = (change: object) =>
      toBlogFigure({ ...pickSnapshot(s()), ...change });
    expect(figure({}).colors).toEqual([3, null]);
    expect(figure({}).rows[0]).not.toHaveProperty("color");
    expect(figure({ chartType: "donut" }).rows[0].color).toBe("muted");
    expect(figure({ chartType: "donut" })).not.toHaveProperty("colors");
    for (const chartType of ["grouped-bar", "line", "donut", "timeline"]) {
      expect(() => renderChart(figure({ chartType }))).not.toThrow();
    }
  });

  it("from a link that aren't in the palette are dropped", () => {
    const read = sanitizeSnapshot(
      {
        ...defaultSnapshot,
        seriesColors: ["red", 99],
        rows: [{ label: "a", values: [1, 2], color: "<script>" }],
      },
      defaultSnapshot
    );
    expect(read?.seriesColors).toEqual([null, null]);
    expect(read?.rows[0]).toEqual({ label: "a", values: [1, 2] });
  });
});

describe("the value axis", () => {
  const chart = { ...defaultSnapshot, unit: " km ", min: 5, max: 100 };

  it("reaches the definition only as far as it's set", () => {
    expect(chartExtras(chart)).toEqual({ unit: "km", min: 5, max: 100 });
    expect(
      chartExtras({ ...chart, unitBefore: true, unitTicks: "all" })
    ).toMatchObject({ unitBefore: true, unitTicks: "all" });
    expect(chartExtras({ ...chart, chartType: "donut" })).toEqual({});
  });

  it("leaves out ends that can't be drawn, and says why", () => {
    const backwards = { ...chart, min: 100, max: 5 };
    expect(axisBlocker(backwards)).toMatch(/below the end/);
    expect(chartExtras(backwards)).toEqual({ unit: "km" });
    const log = {
      ...chart,
      chartType: "line" as const,
      logScale: true,
      min: 0,
    };
    expect(axisBlocker(log)).toMatch(/above 0/);
    expect(() => renderChart(toBlogFigure(log))).not.toThrow();
  });

  it("groups typing a unit or an end into one undo step", () => {
    s().setUnit("k");
    s().setUnit("km");
    s().setAxisEnd("max", 1);
    s().setAxisEnd("max", 12);
    expect(useChartStore.temporal.getState().pastStates).toHaveLength(2);
  });
});

describe("the examples", () => {
  it.each(EXAMPLES.map((e) => [e.title, e] as const))(
    "%s draws, and saves as it is",
    (_, chart) => {
      expect(() => renderChart(toBlogFigure(chart))).not.toThrow();
      expect(JSON.stringify(sanitizeSnapshot(chart, defaultSnapshot))).toBe(
        JSON.stringify(chart)
      );
    }
  );

  it("don't ask to be backed up until they're changed", () => {
    const entry = { id: "a", updatedAt: 1, chart: EXAMPLES[0] };
    expect(needsBackup([entry], null)).toBe(false);
    expect(
      needsBackup(
        [{ ...entry, chart: { ...EXAMPLES[0], title: "Mine" } }],
        null
      )
    ).toBe(true);
  });
});
