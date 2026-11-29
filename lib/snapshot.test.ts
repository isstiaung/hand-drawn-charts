import { describe, it, expect } from "vitest";
import { LIMITS, chartExtras, logBlocker, sanitizeSnapshot } from "./snapshot";
import { defaultSnapshot } from "./store";

describe("sanitizeSnapshot", () => {
  it("passes a valid snapshot through unchanged", () => {
    expect(sanitizeSnapshot(defaultSnapshot, defaultSnapshot)).toEqual(
      defaultSnapshot
    );
  });

  it("returns null without series or rows", () => {
    expect(sanitizeSnapshot(null, defaultSnapshot)).toBeNull();
    expect(sanitizeSnapshot("chart", defaultSnapshot)).toBeNull();
    expect(
      sanitizeSnapshot({ seriesNames: [], rows: [] }, defaultSnapshot)
    ).toBeNull();
  });

  it("fixes malformed rows and values", () => {
    const result = sanitizeSnapshot(
      {
        seriesNames: ["A", 5],
        rows: [
          { label: "r1", values: [1, "2", 3] },
          { values: [Infinity] },
          "junk",
        ],
      },
      defaultSnapshot
    );
    expect(result?.seriesNames).toEqual(["A", "Series 2"]);
    // Anything that isn't a number is an empty cell
    expect(result?.rows).toEqual([
      { label: "r1", values: [1, null] },
      { label: "Row 2", values: [null, null] },
      { label: "Row 3", values: [null, null] },
    ]);
  });

  it("falls back for invalid options", () => {
    const result = sanitizeSnapshot(
      {
        ...defaultSnapshot,
        chartType: "pie",
        fillStyle: "plaid",
        roughness: 99,
        seed: -1,
        title: { evil: true },
      },
      defaultSnapshot
    );
    expect(result).toMatchObject({
      chartType: defaultSnapshot.chartType,
      fillStyle: defaultSnapshot.fillStyle,
      roughness: 4,
      seed: defaultSnapshot.seed,
      title: defaultSnapshot.title,
    });
  });

  it("gives charts saved or shared before the font choice today's default", () => {
    const older: Record<string, unknown> = { ...defaultSnapshot };
    delete older.font;
    expect(sanitizeSnapshot(older, defaultSnapshot)?.font).toBe(
      "shantell-sans"
    );
    expect(
      sanitizeSnapshot(
        { ...defaultSnapshot, font: "comic-sans" },
        defaultSnapshot
      )?.font
    ).toBe("shantell-sans");
    expect(
      sanitizeSnapshot({ ...defaultSnapshot, font: "xkcd" }, defaultSnapshot)
        ?.font
    ).toBe("xkcd");
  });

  it("keeps charts from before horizontal bars upright", () => {
    const older: Record<string, unknown> = { ...defaultSnapshot };
    delete older.horizontal;
    expect(sanitizeSnapshot(older, defaultSnapshot)?.horizontal).toBe(false);
    expect(
      sanitizeSnapshot(
        { ...defaultSnapshot, horizontal: "yes" },
        defaultSnapshot
      )?.horizontal
    ).toBe(false);
    expect(
      sanitizeSnapshot(
        { ...defaultSnapshot, horizontal: true },
        defaultSnapshot
      )?.horizontal
    ).toBe(true);
  });

  it("caps sizes", () => {
    const result = sanitizeSnapshot(
      {
        title: "x".repeat(5000),
        seriesNames: Array.from({ length: 80 }, (_, i) => `S${i}`),
        rows: Array.from({ length: 2000 }, () => ({ label: "r", values: [] })),
      },
      defaultSnapshot
    );
    expect(result?.title).toHaveLength(LIMITS.textLength);
    expect(result?.seriesNames).toHaveLength(LIMITS.series);
    expect(result?.rows).toHaveLength(LIMITS.rows);
  });
});

describe("running totals, targets and log scales", () => {
  const line = { ...defaultSnapshot, chartType: "line" as const };

  it("are off in charts saved or shared before them", () => {
    const older: Record<string, unknown> = { ...defaultSnapshot };
    delete older.cumulative;
    delete older.target;
    delete older.logScale;
    const read = sanitizeSnapshot(older, defaultSnapshot);
    expect([read?.cumulative, read?.target, read?.logScale]).toEqual([
      false,
      null,
      false,
    ]);
  });

  it("read a target, mending what they can and dropping what they can't", () => {
    const read = (target: unknown) =>
      sanitizeSnapshot({ ...defaultSnapshot, target }, defaultSnapshot)?.target;
    expect(read({ value: 52, label: "Goal", as: "pace" })).toEqual({
      value: 52,
      label: "Goal",
      as: "pace",
    });
    expect(read({ value: 5, as: "slope" })).toEqual({
      value: 5,
      label: "",
      as: "level",
    });
    expect(read({ value: "5" })).toBeNull();
    expect(read("junk")).toBeNull();
  });

  it("use a log scale only on a line chart with every value above 0", () => {
    expect(logBlocker(line)).toBeNull();
    expect(logBlocker(defaultSnapshot)).toMatch(/line charts/);
    const zero = {
      ...line,
      rows: [{ label: "a", values: [0, 1] }],
    };
    expect(logBlocker(zero)).toMatch(/above 0/);
    // A gap is fine: it isn't drawn
    expect(
      logBlocker({ ...line, rows: [{ label: "a", values: [null, 1] }] })
    ).toBeNull();
    expect(chartExtras({ ...zero, logScale: true })).toEqual({});
    expect(chartExtras({ ...line, logScale: true })).toEqual({ scale: "log" });
  });

  it("write only what a chart uses into its definition", () => {
    expect(chartExtras(defaultSnapshot)).toEqual({});
    expect(
      chartExtras({
        ...line,
        cumulative: true,
        target: { value: 52, label: "", as: "pace" },
      })
    ).toEqual({ cumulative: true, target: { value: 52, as: "pace" } });
    // Sideways bars can't pace: the target stays, as a level
    expect(
      chartExtras({
        ...defaultSnapshot,
        horizontal: true,
        target: { value: 9, label: "Nine", as: "pace" },
      })
    ).toEqual({ target: { value: 9, label: "Nine" } });
  });
});

describe("notes in saves, links and blog figures", () => {
  it("are read leniently: bad notes are dropped, the rest kept", () => {
    const read = sanitizeSnapshot(
      {
        ...defaultSnapshot,
        notes: [
          { row: 1, series: 0, text: "keep" },
          { row: -1, series: 0, text: "bad row" },
          { row: 0.5, series: 0, text: "not a whole row" },
          { row: 0, text: "no series" },
          "junk",
        ],
      },
      defaultSnapshot
    );
    expect(read?.notes).toEqual([{ row: 1, series: 0, text: "keep" }]);
    const older: Record<string, unknown> = { ...defaultSnapshot };
    delete older.notes;
    expect(sanitizeSnapshot(older, defaultSnapshot)?.notes).toEqual([]);
  });

  it("go into the definition only when the chart can place them", () => {
    expect(
      chartExtras({
        ...defaultSnapshot,
        notes: [
          { row: 1, series: 1, text: "yes" },
          { row: 9, series: 0, text: "past the rows" },
          { row: 0, series: 5, text: "past the series" },
          { row: 0, series: 0, text: "   " },
        ],
      }).notes
    ).toEqual([{ row: 1, series: 1, text: "yes" }]);
  });
});

describe("part charts", () => {
  it("write no axis options into their definition", () => {
    expect(
      chartExtras({
        ...defaultSnapshot,
        chartType: "donut",
        cumulative: true,
        target: { value: 5, label: "", as: "level" },
        notes: [{ row: 0, series: 0, text: "x" }],
      })
    ).toEqual({});
  });
});

describe("notes outside the chart", () => {
  it("are dropped when a saved chart or link is read", () => {
    const read = sanitizeSnapshot(
      {
        ...defaultSnapshot,
        notes: [
          { row: 1, series: 1, text: "fits" },
          { row: 9, series: 0, text: "no such row" },
          { row: 0, series: 7, text: "no such series" },
        ],
      },
      defaultSnapshot
    );
    expect(read?.notes.map((n) => n.text)).toEqual(["fits"]);
  });
});
