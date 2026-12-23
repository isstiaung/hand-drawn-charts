import { describe, expect, it } from "vitest";
import type { ChartDef } from "./def";
import { renderChart, type RenderOptions } from "./render";

// How the blog draws its figures
const BLOG: RenderOptions = {
  width: 480,
  height: 280,
  charWidth: 0.58,
  fontSize: { tick: 13, category: 14, axisTitle: 16, annotation: 15 },
  title: false,
  legend: false,
  palette: "classes",
};
const SIZE = 15;
/** A letter's width as the renderer estimates it without a measurer */
const LETTER = SIZE * 0.6;

interface Written {
  text: string;
  anchor: string;
  x: number;
  /** Its baseline */
  y: number;
  left: number;
  right: number;
}

/** Every note and target label written on the drawing, line by line */
const written = (body: string): Written[] =>
  [
    ...body.matchAll(
      /<text x="([\d.-]+)" y="([\d.-]+)" text-anchor="(\w+)" class="sk-annot"[^>]*>([^<]*)<\/text>/g
    ),
  ].map((m) => {
    const [x, y, anchor, text] = [Number(m[1]), Number(m[2]), m[3], m[4]];
    const width = Array.from(text).length * LETTER;
    const left =
      anchor === "end" ? x - width : anchor === "middle" ? x - width / 2 : x;
    return { text, anchor, x, y, left, right: left + width };
  });

const rows = (list: [string, (number | null)[]][]) =>
  list.map(([label, values]) => ({ label, values }));

// The charts the blog found drawn wrongly at version 5
const hobbies: ChartDef = {
  chart: "grouped-bar",
  horizontal: true,
  unit: "%",
  min: 0,
  max: 100,
  series: ["End of the year", "End of Q3"],
  rows: rows([
    ["Guitar", [100, 20]],
    ["Swimming", [50, 46.15]],
    ["Blog", [73.08, 59.62]],
    ["Podcast", [50, 50]],
    ["Travel", [100, 100]],
  ]),
  fill: "solid",
  notes: [{ row: "Guitar", series: 0, text: '"a last ditch push"' }],
  seed: 7,
};
const books: ChartDef = {
  chart: "stacked-bar",
  series: ["On the list", "Not on the list"],
  rows: rows([
    ["Feb'21", [2, 1]],
    ["Mar'21", [2, 1]],
    ["Apr'21", [1, 3]],
    ["May'21", [1, 2]],
  ]),
  notes: [
    { row: "May'21", series: 0, text: "“I did knock one book off the list”" },
  ],
  seed: 42,
};
const quarters: ChartDef = {
  chart: "line",
  unit: "%",
  series: ["Overall achieved", "Stretch target"],
  rows: rows([
    ["Q1", [23.93, 31.25]],
    ["Q2", [42.46, 61]],
    ["Q3", [68.14, 88]],
    ["Q4", [null, null]],
  ]),
  target: { value: 100, label: "25% a quarter", as: "pace" },
  seed: 7,
};

describe("version 6", () => {
  it("is the newest version, and adds no fields", () => {
    expect(() => renderChart({ ...hobbies, v: 6 }, BLOG)).not.toThrow();
    expect(() => renderChart({ ...hobbies, v: 7 }, BLOG)).toThrow(/version 7/);
  });

  it("draws a chart with no notes or target exactly as version 5 does", () => {
    const plain: ChartDef[] = [
      { ...hobbies, notes: undefined },
      { ...books, notes: undefined },
      { ...quarters, target: undefined },
      { ...books, chart: "donut", notes: undefined },
      {
        chart: "timeline",
        series: ["From", "To"],
        rows: rows([
          ["College", [2010, 2014]],
          ["Work", [2014, 2018]],
        ]),
      },
      { ...quarters, target: { value: 60, as: "level" } },
    ];
    for (const def of plain) {
      for (const opts of [BLOG, {}] as RenderOptions[]) {
        expect(renderChart({ ...def, v: 6 }, opts).body).toBe(
          renderChart({ ...def, v: 5 }, opts).body
        );
      }
    }
  });

  it("keeps a note on sideways bars in its own row", () => {
    const at = (v: number) => {
      const out = renderChart({ ...hobbies, v }, BLOG);
      return { lines: written(out.body), slots: out.slots };
    };
    // Version 5 set it beside Swimming's bars, where it read as Swimming's
    const old = at(5);
    expect(old.lines).toHaveLength(2);
    for (const line of old.lines) {
      expect(line.y).toBeGreaterThan(old.slots[1].top);
    }
    // Version 6: on one line against Guitar's long bar, clear of
    // Swimming's row
    const now = at(6);
    expect(now.lines.map((l) => l.text)).toEqual([
      "&quot;a last ditch push&quot;",
    ]);
    expect(now.lines[0].y + SIZE * 0.25).toBeLessThanOrEqual(now.slots[1].top);
  });

  it("keeps a note on sideways stacked bars in its own row too", () => {
    const def: ChartDef = {
      chart: "stacked-bar",
      horizontal: true,
      series: ["Plan", "Real"],
      rows: rows([
        ["Guitar", [60, 40]],
        ["Swimming", [60, 40]],
        ["Blog", [50, 30]],
        ["Podcast", [40, 35]],
        ["Travel", [30, 10]],
      ]),
      notes: [{ row: 1, series: 0, text: "a last ditch push" }],
      seed: 7,
    };
    const old = renderChart({ ...def, v: 5 }, BLOG);
    expect(written(old.body)[0].y).toBeLessThan(old.slots[1].top);
    const now = renderChart({ ...def, v: 6 }, BLOG);
    const [note] = written(now.body);
    expect(note.y - SIZE * 0.8).toBeGreaterThanOrEqual(now.slots[1].top);
    expect(note.y + SIZE * 0.25).toBeLessThanOrEqual(now.slots[1].bottom);
  });

  it("writes a short note straight after a sideways bar's end, with no arrow", () => {
    const def: ChartDef = {
      chart: "grouped-bar",
      horizontal: true,
      series: ["n"],
      rows: rows([
        ["Alpha", [90]],
        ["Beta", [40]],
        ["Delta", [10]],
      ]),
      max: 100,
      notes: [{ row: 2, series: 0, text: "barely begun" }],
      seed: 5,
    };
    const out = renderChart({ ...def, v: 6 }, BLOG);
    const [note] = written(out.body);
    expect(note.anchor).toBe("start");
    // Level with its bar, which is the row's middle
    const middle = (out.slots[2].top + out.slots[2].bottom) / 2;
    expect(Math.abs(note.y - SIZE * 0.3 - middle)).toBeLessThan(4);
    expect(out.body).not.toMatch(/<path d="[^"]*" class="sk-annot"/);
  });

  it("gives a note too wide for its column a third line, over its own bars", () => {
    const lines = (v: number) => {
      const out = renderChart({ ...books, v }, BLOG);
      return { lines: written(out.body), slots: out.slots };
    };
    // Version 5: two lines, the first across April's bar
    const old = lines(5);
    expect(old.lines).toHaveLength(2);
    const barEnd = (slot: { x: number; width: number }) =>
      slot.x + slot.width * 0.85;
    expect(Math.min(...old.lines.map((l) => l.left))).toBeLessThan(
      barEnd(old.slots[2])
    );
    const now = lines(6);
    expect(now.lines.map((l) => l.text)).toEqual([
      "“I did knock",
      "one book off",
      "the list”",
    ]);
    expect(Math.min(...now.lines.map((l) => l.left))).toBeGreaterThan(
      barEnd(now.slots[2])
    );
    // ...and above May's stack, which reaches the tick for 3, not on it
    const tick = /<text x="[\d.-]+" y="([\d.-]+)"[^>]*class="fig-axis"[^>]*>3</;
    const stackTop =
      Number(tick.exec(renderChart({ ...books, v: 6 }, BLOG).body)![1]) - 5;
    expect(Math.max(...now.lines.map((l) => l.y)) + SIZE * 0.25).toBeLessThan(
      stackTop
    );
  });

  it("keeps two lines when they fit", () => {
    const def: ChartDef = {
      ...books,
      notes: [{ row: "Mar'21", series: 1, text: "a slow enough month for me" }],
    };
    expect(written(renderChart({ ...def, v: 6 }, BLOG).body)).toHaveLength(2);
  });

  it("sets a pace target's label where no series' line runs through it", () => {
    const label = (v: number) => {
      const out = renderChart({ ...quarters, v }, BLOG);
      const [found] = written(out.body);
      return { found, slots: out.slots };
    };
    // Version 5: above the pace line, across the stretch target's
    const old = label(5);
    expect(old.found.anchor).toBe("end");
    // Version 6: under the pace line, past where the lines stop (Q3)
    const now = label(6);
    expect(now.found.text).toBe("25% a quarter");
    expect(now.found.anchor).toBe("start");
    const q3 = now.slots[2].x + now.slots[2].width / 2;
    expect(now.found.left).toBeGreaterThan(q3 + 5);
    expect(now.found.right).toBeLessThanOrEqual(480);
  });

  it("draws the same thing every time", () => {
    for (const def of [hobbies, books, quarters]) {
      expect(renderChart({ ...def, v: 6 }, BLOG).body).toBe(
        renderChart({ ...def, v: 6 }, BLOG).body
      );
    }
  });
});
