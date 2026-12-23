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
  /** Its baseline */
  y: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Every note and target label written on the drawing, line by line */
const written = (body: string, letter = LETTER): Written[] =>
  [
    ...body.matchAll(
      /<text x="([\d.-]+)" y="([\d.-]+)" text-anchor="(\w+)" class="sk-annot"[^>]*>([^<]*)<\/text>/g
    ),
  ].map((m) => {
    const [x, y, anchor, text] = [Number(m[1]), Number(m[2]), m[3], m[4]];
    const width = Array.from(text).length * letter;
    const left =
      anchor === "end" ? x - width : anchor === "middle" ? x - width / 2 : x;
    return {
      text,
      anchor,
      y,
      left,
      right: left + width,
      top: y - SIZE * 0.8,
      bottom: y + SIZE * 0.25,
    };
  });

/** Each arrow's curve, as where it starts and where it ends */
const arrows = (body: string) =>
  [
    ...body.matchAll(
      /<path d="M([\d.-]+) ([\d.-]+) C[^"]*?([\d.-]+) ([\d.-]+)(?: M[^"]*)?" class="sk-annot"/g
    ),
  ]
    .map((m) => m.slice(1, 5).map(Number))
    // Not the two short strokes of its head
    .filter(([x0, y0, x1, y1]) => Math.hypot(x1 - x0, y1 - y0) > 20);

/** How many arrows run through words, going by the arrow's straight line */
const arrowsThroughWords = (body: string) =>
  arrows(body).filter(([x0, y0, x1, y1]) =>
    written(body).some((box) =>
      [2, 3, 4, 5, 6, 7, 8].some((k) => {
        const x = x0 + ((x1 - x0) * k) / 10;
        const y = y0 + ((y1 - y0) * k) / 10;
        return x > box.left && x < box.right && y > box.top && y < box.bottom;
      })
    )
  ).length;

const rows = (list: [string, (number | null)[]][]) =>
  list.map(([label, values]) => ({ label, values }));

// The charts the blog found drawn worse at version 6 than at 5
const year: ChartDef = {
  chart: "line",
  cumulative: true,
  unit: "%",
  xLabel: "Quarter",
  yLabel: "% of the year's goals",
  series: ["Year so far"],
  rows: rows([
    ["Q1", [23.85]],
    ["Q2", [26.23]],
    ["Q3", [26.69]],
    ["Q4", [14.42]],
  ]),
  target: { value: 100, label: "25% a quarter", as: "pace" },
  notes: [{ row: "Q4", series: 0, text: "my worst performing quarter yet" }],
  seed: 42,
};
const goals: ChartDef = {
  chart: "grouped-bar",
  horizontal: true,
  fill: "solid",
  unit: "%",
  min: 0,
  max: 100,
  series: ["Done"],
  rows: rows([
    ["Run", [12]],
    ["Read", [40]],
    ["Swim", [100]],
    ["Write", [35]],
    ["Cook", [60]],
    ["Sleep", [22]],
  ]),
  notes: [{ row: "Swim", series: 0, text: "learnt how to swim" }],
  seed: 7,
};

describe("version 7", () => {
  it("is the newest version, and adds no fields", () => {
    expect(() => renderChart({ ...goals, v: 7 }, BLOG)).not.toThrow();
    expect(() => renderChart({ ...goals, v: 8 }, BLOG)).toThrow(/version 8/);
  });

  it("draws a chart with no notes exactly as version 6 does", () => {
    const plain: ChartDef[] = [
      { ...year, notes: undefined },
      { ...year, notes: undefined, target: { value: 60, label: "Goal" } },
      { ...goals, notes: undefined },
      { ...goals, notes: undefined, horizontal: false, target: year.target },
      { chart: "donut", series: goals.series, rows: goals.rows },
    ];
    for (const def of plain) {
      for (const opts of [BLOG, {}] as RenderOptions[]) {
        expect(renderChart({ ...def, v: 7 }, opts).body).toBe(
          renderChart({ ...def, v: 6 }, opts).body
        );
      }
    }
  });

  it("keeps a target's label out of the way of a note's arrow", () => {
    // The blog measures its text; these widths are near its font's
    const letter = SIZE * 0.56;
    const measured: RenderOptions = {
      ...BLOG,
      charWidth: 0.62,
      measureText: (texts, size) =>
        texts.map((t) => Array.from(t).length * size * 0.56),
    };
    const at = (v: number) => {
      const out = renderChart({ ...year, v }, measured);
      const [label, note] = written(out.body, letter);
      const q4 = out.slots[3].x + out.slots[3].width / 2;
      return { label, note, q4 };
    };
    // Version 6 set the label under the line's end, between the note and
    // the point it marks, so the arrow ran through it
    const old = at(6);
    expect(old.label.text).toBe("25% a quarter");
    expect(old.label.left).toBeLessThan(old.q4);
    expect(old.label.right).toBeGreaterThan(old.q4);
    expect(old.label.bottom).toBeLessThan(old.note.top);
    // Version 7: back along the line, clear of the point
    const now = at(7);
    expect(now.label.text).toBe("25% a quarter");
    expect(now.label.right).toBeLessThan(now.q4 - 30);
    expect(now.note.text).toBe(old.note.text);
  });

  it("keeps a note's arrow off another note's words", () => {
    const def: ChartDef = {
      chart: "line",
      series: ["n"],
      rows: rows([
        ["R1", [78]],
        ["R2", [5]],
        ["R3", [7]],
        ["R4", [19]],
      ]),
      notes: [
        { row: 1, series: 0, text: "nearly there" },
        { row: 2, series: 0, text: "caught up" },
      ],
      seed: 3,
    };
    expect(arrowsThroughWords(renderChart({ ...def, v: 6 }, BLOG).body)).toBe(
      1
    );
    const now = renderChart({ ...def, v: 7 }, BLOG).body;
    expect(written(now)).toHaveLength(2);
    expect(arrowsThroughWords(now)).toBe(0);
  });

  it("doesn't write a note over a solid bar that fills its row", () => {
    const at = (v: number) => {
      const out = renderChart({ ...goals, v }, BLOG);
      const [note] = written(out.body);
      return { note, swim: out.slots[2], body: out.body };
    };
    // Version 6: on the bar, which runs to the plot's edge
    const old = at(6);
    expect(old.note.top).toBeGreaterThan(old.swim.top);
    expect(old.note.bottom).toBeLessThan(old.swim.bottom);
    // Version 7: under its end, past where the next row's bar stops, with
    // a short arrow to say whose it is
    const now = at(7);
    expect(now.note.text).toBe("learnt how to swim");
    const bar = (now.swim.bottom - now.swim.top) * 0.7;
    const middle = (now.swim.top + now.swim.bottom) / 2;
    expect(now.note.top).toBeGreaterThanOrEqual(middle + bar / 2);
    const write = now.swim.x + now.swim.width * 0.35;
    expect(now.note.left).toBeGreaterThan(write + 10);
    expect(now.body).toMatch(/<path d="[^"]*" class="sk-annot"/);
  });

  it("still writes a short note straight after its bar, with no arrow", () => {
    const def: ChartDef = {
      ...goals,
      notes: [{ row: "Run", series: 0, text: "barely begun" }],
    };
    const out = renderChart({ ...def, v: 7 }, BLOG);
    expect(out.body).toBe(renderChart({ ...def, v: 6 }, BLOG).body);
    expect(out.body).not.toMatch(/<path d="[^"]*" class="sk-annot"/);
  });

  it("leaves a note on a sketched bar where version 6 put it", () => {
    // Words read over hatching, so staying in its own row still wins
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
    const now = renderChart({ ...def, v: 7 }, BLOG);
    const [note] = written(now.body);
    expect(note.top).toBeGreaterThanOrEqual(now.slots[1].top);
    expect(note.bottom).toBeLessThanOrEqual(now.slots[1].bottom);
  });

  it("draws the same thing every time", () => {
    for (const def of [year, goals]) {
      expect(renderChart({ ...def, v: 7 }, BLOG).body).toBe(
        renderChart({ ...def, v: 7 }, BLOG).body
      );
    }
  });
});
