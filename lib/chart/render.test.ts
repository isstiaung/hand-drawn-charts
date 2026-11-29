import { describe, it, expect } from "vitest";
import { renderChart, type RenderOptions } from "./render";
import type { ChartDef } from "./def";
import { cellCounts } from "./parts";
import { spansOf } from "./timeline";
import { readChartDef } from "./def";

// How the blog calls it: its own CSS, its own title and key in HTML
const BLOG: RenderOptions = {
  palette: "classes",
  title: false,
  legend: false,
  fontSize: { tick: 10, category: 11, axisTitle: 13 },
};

// Version 2: version 1 plus the optional fields many of these tests use
const def: ChartDef = {
  v: 2,
  type: "sketch",
  chart: "grouped-bar",
  title: "Plan vs reality",
  xLabel: "Quarter",
  yLabel: "Goals done",
  series: ["Plan", "Reality"],
  rows: [
    { label: "Q1", values: [10, 8] },
    { label: "Q2", values: [20, 23] },
    { label: "Q3", values: [30, 26] },
  ],
  roughness: 1.5,
  fill: "hachure",
  seed: 7,
};

const ticks = (body: string) =>
  [...body.matchAll(/class="fig-axis"[^>]*>([^<]*)</g)].map((m) => m[1]);

describe("renderChart", () => {
  it("renders with no DOM", () => {
    expect(typeof document).toBe("undefined");
    const { width, height, body } = renderChart(def, BLOG);
    expect([width, height]).toEqual([480, 280]);
    expect(body).toContain("<path");
    expect(body.startsWith("<svg")).toBe(false);
  });

  it("gives byte-identical output for the same input", () => {
    for (const chart of ["grouped-bar", "stacked-bar", "line"] as const) {
      const d = { ...def, chart };
      expect(renderChart(d, BLOG).body).toBe(renderChart(d, BLOG).body);
    }
    // Dots are the fill roughjs scatters with Math.random
    const dots = { ...def, fill: "dots" as const };
    expect(renderChart(dots, BLOG).body).toBe(renderChart(dots, BLOG).body);
    expect(renderChart({ ...def, seed: 8 }, BLOG).body).not.toBe(
      renderChart(def, BLOG).body
    );
  });

  it("escapes every piece of user text", () => {
    const evil = '<script>alert("x")</script>&\'';
    const { body } = renderChart(
      {
        ...def,
        title: evil,
        xLabel: evil,
        yLabel: evil,
        series: [evil, "b"],
        rows: [{ label: evil, values: [1, 2] }],
      },
      { ...BLOG, title: true, legend: true }
    );
    expect(body).not.toContain("<script");
    expect(body).toContain(
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;&amp;&#39;"
    );
  });

  it("returns one slot per row, left to right inside the drawing", () => {
    const { slots, width } = renderChart(def, BLOG);
    expect(slots.map((s) => s.label)).toEqual(["Q1", "Q2", "Q3"]);
    for (const [i, s] of slots.entries()) {
      expect(s.width).toBeGreaterThan(0);
      expect(s.bottom).toBeGreaterThan(s.top);
      expect(s.x + s.width).toBeLessThanOrEqual(width);
      if (i > 0) expect(s.x).toBeGreaterThanOrEqual(slots[i - 1].x);
    }
  });

  it("paints only with currentColor and classes under the classes palette", () => {
    const { body } = renderChart(
      {
        ...def,
        series: ["a", "b", "c", "d", "e"],
        rows: [{ label: "x", values: [1, 2, 3, 4, 5] }],
      },
      { ...BLOG, legend: true }
    );
    expect(body).not.toMatch(/#[0-9a-f]{3,6}\b|black|white|font-family/i);
    expect(body).not.toMatch(/(stroke|fill)="(?!currentColor|none")/);
    for (const name of [
      "sk-ink",
      "sk-grid",
      "sk-c0",
      "sk-c3",
      "fig-axis",
      "sk-cat",
      "sk-axis-title",
    ]) {
      expect(body).toContain(`class="${name}"`);
    }
    // A fifth series reuses the first colour
    expect(body).not.toContain("sk-c4");
  });

  it("marks the zero line when values cross zero", () => {
    const { body } = renderChart(
      { ...def, rows: [{ label: "a", values: [5, -3] }] },
      BLOG
    );
    expect(body).toContain('class="sk-zero"');
  });

  it("keeps the app's look under the app palette", () => {
    const { body, height } = renderChart(def);
    expect(body).toContain('font-family="Shantell Sans, cursive"');
    expect(body).toContain('stroke="#ec4647"');
    expect(body).toContain(">Plan vs reality<");
    // The legend hangs below the given height
    expect(height).toBeGreaterThan(280);
  });

  it("draws text in the font asked for under app, and none under classes", () => {
    const xkcd = renderChart(def, { fontFamily: "xkcd, cursive" }).body;
    expect(xkcd).toContain('font-family="xkcd, cursive"');
    expect(xkcd).not.toContain("Shantell");
    // The font is an attribute, so it can't break out of one
    expect(renderChart(def, { fontFamily: '"Odd" Font, <x>' }).body).toContain(
      'font-family="&quot;Odd&quot; Font, &lt;x&gt;"'
    );
    expect(
      renderChart(def, { ...BLOG, fontFamily: "xkcd, cursive" }).body
    ).not.toContain("font-family");
  });

  it("sizes text as asked, and leaves out the title and key when asked", () => {
    const { body, height } = renderChart(def, BLOG);
    expect(body).toMatch(/class="fig-axis" font-size="10"/);
    expect(body).toMatch(/class="sk-cat" font-size="11"/);
    expect(body).not.toContain("sk-title");
    expect(body).not.toContain("sk-key");
    expect(height).toBe(280);
  });

  it("stands bars on zero and lets a line keep its own range", () => {
    const visits: ChartDef = {
      ...def,
      series: ["Visits"],
      rows: [980, 995, 1000].map((v, i) => ({ label: `M${i}`, values: [v] })),
    };
    expect(ticks(renderChart(visits, BLOG).body)[0]).toBe("0");
    expect(
      ticks(renderChart({ ...visits, chart: "line" }, BLOG).body)[0]
    ).not.toBe("0");
  });

  it("abbreviates big ticks, then adds the unit", () => {
    const money: ChartDef = {
      ...def,
      unit: " km",
      rows: [
        { label: "North", values: [1500000, 900000] },
        { label: "East", values: [800000, 400000] },
      ],
    };
    expect(ticks(renderChart(money, BLOG).body)).toEqual([
      "0 km",
      "500K km",
      "1M km",
      "1.5M km",
    ]);
  });

  it("reads a definition with no version as version 1, and refuses others", () => {
    const unversioned: Partial<ChartDef> = { ...def };
    delete unversioned.v;
    expect(renderChart(unversioned, BLOG).body).toBe(
      renderChart(def, BLOG).body
    );
    expect(renderChart({ ...def, v: 1 }, BLOG).body).toBe(
      renderChart(def, BLOG).body
    );
    expect(() => renderChart({ ...def, v: 3 }, BLOG)).toThrow(/version 3/);
  });

  it("keeps version 1 to what it always meant: newer fields need v: 2", () => {
    const v1 = { ...def, v: 1 };
    const newer: [Partial<ChartDef>, RegExp][] = [
      [{ horizontal: true }, /"horizontal"/],
      [{ cumulative: true }, /"cumulative"/],
      [{ target: { value: 5 } }, /"target"/],
      [{ chart: "line", scale: "log" }, /"scale"/],
      [{ notes: [{ row: 0, text: "x" }] }, /"notes"/],
      [{ rows: [{ label: "a", values: [1, null] }] }, /null/],
      [{ chart: "donut" }, /a donut/],
    ];
    for (const [extra, field] of newer) {
      const d = { ...v1, ...extra } as ChartDef;
      expect(() => renderChart(d, BLOG), JSON.stringify(extra)).toThrow(field);
      expect(() => renderChart(d, BLOG)).toThrow(/needs "v": 2/);
      // The same chart as version 2 draws
      expect(() => renderChart({ ...d, v: 2 }, BLOG)).not.toThrow();
    }
  });

  it("throws a clear error for anything it can't draw", () => {
    expect(() => renderChart({ ...def, chart: "pie" }, BLOG)).toThrow(
      /chart "pie"/
    );
    expect(() => renderChart({ ...def, rows: [] }, BLOG)).toThrow(
      /at least one row/
    );
    expect(() =>
      renderChart({ ...def, rows: [{ label: "Q1", values: ["10", 8] }] }, BLOG)
    ).toThrow(/row 1 \("Q1"\): value 1 isn't a number/);
    expect(() =>
      renderChart({ ...def, rows: [{ label: "Q1", values: [1] }] }, BLOG)
    ).toThrow(/needs 2 values/);
    expect(() => renderChart(def, { ...BLOG, width: 40, height: 40 })).toThrow(
      RangeError
    );
  });

  it("draws the same charts as last time", () => {
    for (const chart of ["grouped-bar", "stacked-bar", "line"] as const) {
      expect(renderChart({ ...def, chart }, BLOG).body).toMatchSnapshot(chart);
    }
    for (const chart of ["grouped-bar", "stacked-bar"] as const) {
      expect(
        renderChart({ ...def, chart, horizontal: true }, BLOG).body
      ).toMatchSnapshot(`horizontal ${chart}`);
    }
  });
});

describe("horizontal bars", () => {
  const goals: ChartDef = {
    ...def,
    chart: "grouped-bar",
    horizontal: true,
    unit: "%",
    rows: [
      { label: "Weight Loss - Output", values: [44, 83] },
      { label: "Guitar - Output", values: [5, 7] },
      { label: "Swimming - Custom", values: [100, 100] },
    ],
  };

  it("gives each row a strip across the plot, top to bottom, as its slot", () => {
    const { slots } = renderChart(goals, BLOG);
    expect(slots.map((s) => s.label)).toEqual(goals.rows.map((r) => r.label));
    const [first] = slots;
    for (const slot of slots) {
      // Same strip across, stacked downwards with no gaps
      expect([slot.x, slot.width]).toEqual([first.x, first.width]);
    }
    for (let i = 1; i < slots.length; i++) {
      expect(slots[i].top).toBeCloseTo(slots[i - 1].bottom, 1);
    }
    expect(first.width).toBeGreaterThan(200);
  });

  it("writes row labels in full at the left, and values along the bottom", () => {
    const { body } = renderChart(goals, BLOG);
    for (const row of goals.rows) {
      expect(body).toContain(`>${row.label}</text>`);
    }
    // Row labels end at the axis; value labels sit centred under it
    expect(body).toMatch(/text-anchor="end"[^>]*class="sk-cat"/);
    expect(ticks(body)).toEqual(["0%", "20%", "40%", "60%", "80%", "100%"]);
  });

  it("cuts a row label that would take more than 40% of the width", () => {
    const long = "A goal with a name far too long to fit beside a chart";
    const { body } = renderChart(
      { ...goals, rows: [{ label: long, values: [1, 2] }] },
      BLOG
    );
    expect(body).not.toContain(long);
    expect(body).toMatch(/>A goal with[^<]*…<\/text>/);
  });

  it("puts each axis title with the axis it names", () => {
    const { body } = renderChart(
      { ...goals, xLabel: "Goal", yLabel: "Done" },
      BLOG
    );
    // The rows' title (xLabel) stands up at the left; values' along the bottom
    expect(body).toMatch(/transform="rotate\(-90\)"[^>]*>Goal</);
    expect(body).not.toMatch(/rotate\(-90\)"[^>]*>Done</);
    expect(body).toContain(">Done</text>");
  });

  it("draws negative values left of a zero line", () => {
    const { body } = renderChart(
      { ...goals, rows: [{ label: "a", values: [5, -3] }] },
      BLOG
    );
    expect(body).toContain('class="sk-zero"');
  });

  it("is deterministic, and differs from the upright chart", () => {
    const a = renderChart(goals, BLOG).body;
    expect(renderChart(goals, BLOG).body).toBe(a);
    expect(renderChart({ ...goals, horizontal: false }, BLOG).body).not.toBe(a);
  });

  it("refuses horizontal lines, and a horizontal that isn't true or false", () => {
    expect(() =>
      renderChart({ ...def, chart: "line", horizontal: true }, BLOG)
    ).toThrow(/bar charts/);
    expect(() =>
      renderChart({ ...def, horizontal: "yes" as unknown as boolean }, BLOG)
    ).toThrow(/true or false/);
  });
});

describe("after the adversarial pass", () => {
  const money: ChartDef = {
    ...def,
    rows: [
      { label: "North", values: [1500000, 900000] },
      { label: "East", values: [800000, -400000] },
    ],
  };

  it("labels the part of a bar axis below zero", () => {
    expect(ticks(renderChart(money, BLOG).body)).toEqual([
      "-500K",
      "0",
      "500K",
      "1M",
      "1.5M",
    ]);
    const stacked = ticks(
      renderChart({ ...money, chart: "stacked-bar" }, BLOG).body
    );
    expect(stacked[0]).toBe("-500K");
    expect(stacked.at(-1)).toBe("2.5M");
  });

  it("only keeps a title band for text that's there", () => {
    const sizes = { tick: 13, category: 14, axisTitle: 16 };
    const opts = { ...BLOG, fontSize: sizes };
    const labelled = renderChart(def, opts);
    const bare = renderChart({ ...def, xLabel: "", yLabel: "" }, opts);
    expect(bare.body).not.toContain("sk-axis-title");
    // The plot grows into the freed bands: lower at the bottom, wider at the left
    expect(bare.slots[0].bottom).toBeGreaterThan(labelled.slots[0].bottom + 20);
    expect(bare.slots[0].x).toBeLessThan(labelled.slots[0].x);
    // The blog's phone sizes are used exactly
    expect(labelled.body).toMatch(/class="fig-axis" font-size="13"/);
    expect(labelled.body).toMatch(/class="sk-cat" font-size="14"/);
    expect(labelled.body).toMatch(/class="sk-axis-title" font-size="16"/);
    const untitled = renderChart(
      { ...def, title: "" },
      { ...opts, title: true }
    );
    expect(untitled.slots[0].top).toBe(13);
  });

  it("refuses options that would hang roughjs, with an error to catch", () => {
    expect(
      renderChart(def, { ...BLOG, fontSize: { tick: undefined } }).body
    ).toBe(renderChart(def, { ...BLOG, fontSize: {} }).body);
    const bad: RenderOptions[] = [
      { fontSize: { tick: NaN } },
      { charWidth: NaN },
      { width: Infinity },
      { height: -1 },
      { width: "480" as unknown as number },
      { precision: -1 },
      { precision: 1.5 },
    ];
    for (const opts of bad) {
      expect(() => renderChart(def, opts), JSON.stringify(opts)).toThrow(
        RangeError
      );
    }
    expect(() =>
      renderChart(def, { palette: "nope" as unknown as "app" })
    ).toThrow(/palette/);
    for (const fontFamily of ["", "  ", 3 as unknown as string]) {
      expect(() => renderChart(def, { fontFamily })).toThrow(TypeError);
    }
    expect(() =>
      renderChart(def, {
        fontSize: { tik: 3 } as unknown as RenderOptions["fontSize"],
      })
    ).toThrow(/tik/);
  });

  it("falls back to estimates when a measurer returns NaN", () => {
    const { body } = renderChart(def, {
      ...BLOG,
      measureText: (texts) => texts.map(() => NaN),
    });
    expect(body).not.toContain("NaN");
  });

  it("writes numbers inside transforms at the output precision", () => {
    const crowded: ChartDef = {
      ...def,
      rows: Array.from({ length: 13 }, (_, i) => ({
        label: `A rather long label ${i}`,
        values: [i, i + 1],
      })),
    };
    const { body, width } = renderChart(crowded, {
      ...BLOG,
      width: 457,
      legend: true,
    });
    const numbers = [...body.matchAll(/transform="[^"]*"/g)].flatMap((m) =>
      m[0].match(/-?\d+(\.\d+)?/g)
    );
    expect(numbers.length).toBeGreaterThan(0);
    for (const n of numbers)
      expect(n!.split(".")[1]?.length ?? 0).toBeLessThanOrEqual(2);
    expect(width).toBe(457);
  });

  it("never splits an emoji, and drops characters XML can't carry", () => {
    const { body } = renderChart(
      {
        ...def,
        title: "a\u0000b\u000cc\u001b",
        rows: [{ label: "abcdefghijklmn😀😀😀", values: [1, 2] }],
      },
      { ...BLOG, title: true }
    );
    expect(body).toContain(">abcdefghijklmn😀…<");
    expect(body).toContain(">abc<");
    expect(body).not.toMatch(
      /[\u0000-\u0008\u000B\u000C\u000E-\u001F]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/
    );
  });

  it("rejects magnitudes it can't scale, and writes tiny ticks as exponents", () => {
    expect(() =>
      renderChart({ ...def, rows: [{ label: "x", values: [1e16, 1] }] }, BLOG)
    ).toThrow(/beyond/);
    const tiny = ticks(
      renderChart(
        { ...def, rows: [{ label: "x", values: [1e-21, 3e-21] }] },
        BLOG
      ).body
    );
    expect(new Set(tiny).size).toBe(tiny.length);
    expect(tiny).toContain("1e-21");
  });
});

describe("slanted labels", () => {
  it("keep the first one inside the drawing when there's no y title", () => {
    const months = [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December",
    ];
    const charWidth = 0.6;
    const category = 14;
    const { body } = renderChart(
      {
        chart: "stacked-bar",
        series: ["a"],
        rows: months.map((label, i) => ({ label, values: [i + 1] })),
      },
      {
        ...BLOG,
        charWidth,
        fontSize: { tick: 13, category, axisTitle: 16 },
      }
    );
    const first = body.match(
      /<text x="([\d.]+)"[^>]*class="sk-cat"[^>]*transform="rotate\(-30[^>]*>January</
    );
    expect(first).not.toBeNull();
    // The rotated box's top-left corner: the text's width times cos 30°,
    // plus half its ascent (about 0.8 of the font size) times sin 30°
    const leftEdge =
      Number(first![1]) -
      "January".length * charWidth * category * Math.cos(Math.PI / 6) -
      0.5 * 0.8 * category;
    expect(leftEdge).toBeGreaterThanOrEqual(0);
  });
});

describe("gaps, running totals, targets and log scales", () => {
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"];
  const reading: ChartDef = {
    ...def,
    chart: "line",
    series: ["Books"],
    // The post was written in April: later months are still to come
    rows: months.map((label, i) => ({
      label,
      values: [i < 4 ? [6, 2, 5, 11][i] : null],
    })),
  };
  const paths = (body: string, cls: string) =>
    [...body.matchAll(new RegExp(`<path [^>]*class="${cls}"[^>]*>`, "g"))].map(
      (m) => m[0]
    );

  it("keeps a row with no value on the axis, drawing nothing for it", () => {
    const { slots, body } = renderChart(reading, BLOG);
    expect(slots.map((s) => s.label)).toEqual(months);
    expect(body).toContain(">Jun</text>");
    // Four points; nothing drawn for May and June
    const withGaps = renderChart(reading, BLOG).body;
    const full = renderChart(
      { ...reading, rows: reading.rows.map((r) => ({ ...r, values: [3] })) },
      BLOG
    ).body;
    expect(withGaps.length).toBeLessThan(full.length);
  });

  it("breaks a line at a gap and picks it up after", () => {
    const gappy = {
      ...reading,
      rows: reading.rows.map((r, i) => ({
        ...r,
        values: [i === 2 ? null : i + 1],
      })),
    };
    const lines = (d: ChartDef) =>
      paths(renderChart(d, BLOG).body, "sk-c0").filter(
        (p) => p.includes('fill="none"') && p.includes('stroke-width="2.5"')
      );
    // A run of two before the gap, three after: one path each
    expect(lines(gappy)).toHaveLength(2);
    expect(
      lines({
        ...gappy,
        rows: gappy.rows.map((r, i) => ({ ...r, values: [i + 1] })),
      })
    ).toHaveLength(1);
  });

  it("skips a gap in bars, grouped or stacked, sideways or not", () => {
    for (const chart of ["grouped-bar", "stacked-bar"] as const) {
      for (const horizontal of [false, true]) {
        const d: ChartDef = {
          ...def,
          chart,
          horizontal,
          rows: [
            { label: "a", values: [3, null] },
            { label: "b", values: [null, null] },
          ],
        };
        const { body, slots } = renderChart(d, BLOG);
        expect(slots).toHaveLength(2);
        expect(paths(body, "sk-c1")).toHaveLength(0);
      }
    }
  });

  it("draws a running total, skipping gaps", () => {
    const top = (d: ChartDef) =>
      Math.max(...ticks(renderChart(d, BLOG).body).map(Number));
    expect(top(reading)).toBeLessThan(15);
    // 6 + 2 + 5 + 11 = 24 by April
    expect(top({ ...reading, cumulative: true })).toBeGreaterThanOrEqual(24);
  });

  it("draws a level target as a dashed line with its label, and reaches it", () => {
    const { body } = renderChart(
      { ...def, target: { value: 50, label: "Goal" } },
      BLOG
    );
    const [line] = paths(body, "sk-target");
    expect(line).toContain('stroke-dasharray="7 5"');
    expect(body).toMatch(/class="sk-annot"[^>]*>Goal</);
    expect(Math.max(...ticks(body).map(Number))).toBeGreaterThanOrEqual(50);
  });

  it("draws a pace target rising to its value at the last row", () => {
    const d: ChartDef = {
      ...reading,
      cumulative: true,
      target: { value: 52, label: "52 for the year", as: "pace" },
    };
    const { body } = renderChart(d, BLOG);
    const [pace] = paths(body, "sk-target");
    // One point at the plot's left edge, then one per row
    const points = pace.match(/d="M[^"]*"/)![0].split(/[ML]/).length;
    expect(points).toBeGreaterThan(2);
    expect(body).toContain(">52 for the year</text>");
    expect(Math.max(...ticks(body).map(Number))).toBeGreaterThanOrEqual(52);
  });

  it("draws a level target upright on horizontal bars; pace needs upright", () => {
    const sideways = { ...def, horizontal: true, target: { value: 25 } };
    expect(paths(renderChart(sideways, BLOG).body, "sk-target")).toHaveLength(
      1
    );
    expect(() =>
      renderChart({ ...sideways, target: { value: 25, as: "pace" } }, BLOG)
    ).toThrow(/upright/);
  });

  it("spaces a log axis by powers of ten", () => {
    const odds: ChartDef = {
      ...def,
      chart: "line",
      series: ["Chance"],
      unit: "%",
      rows: Array.from({ length: 30 }, (_, i) => ({
        label: String(i + 1),
        values: [100 / 2 ** (i + 1)],
      })),
      scale: "log",
    };
    const labels = ticks(renderChart(odds, BLOG).body);
    expect(labels[0]).toMatch(/^1e-\d+%$/);
    expect(labels).toContain("1%");
    expect(labels.at(-1)).toBe("100%");
    // Linear would flatten everything after the tenth round onto zero
    expect(
      ticks(renderChart({ ...odds, scale: "linear" }, BLOG).body)
    ).toContain("0%");
  });

  it("refuses what a log axis can't show", () => {
    const line: ChartDef = { ...def, chart: "line", scale: "log" };
    expect(() => renderChart({ ...line, chart: "grouped-bar" }, BLOG)).toThrow(
      /line charts/
    );
    expect(() =>
      renderChart({ ...line, rows: [{ label: "a", values: [0, 1] }] }, BLOG)
    ).toThrow(/above 0/);
    expect(() => renderChart({ ...line, target: { value: -1 } }, BLOG)).toThrow(
      /target above 0/
    );
  });

  it("refuses targets and options it can't read", () => {
    const bad = [
      { target: 5 },
      { target: { label: "x" } },
      { target: { value: 5, as: "slope" } },
      { cumulative: "yes" },
      { scale: "sqrt" },
      { rows: [{ label: "a", values: [1, undefined] }] },
    ];
    for (const extra of bad) {
      expect(
        () => renderChart({ ...def, ...extra } as ChartDef, BLOG),
        JSON.stringify(extra)
      ).toThrow(/Chart definition/);
    }
  });

  it("sizes annotation text as asked", () => {
    const { body } = renderChart(
      { ...def, target: { value: 30, label: "Goal" } },
      { ...BLOG, fontSize: { annotation: 9 } }
    );
    expect(body).toMatch(/class="sk-annot" font-size="9">Goal</);
  });
});

describe("notes", () => {
  const annots = (body: string) =>
    [...body.matchAll(/class="sk-annot"[^>]*>([^<]*)<\/text>/g)].map(
      (m) => m[1]
    );
  const leaders = (body: string) =>
    (body.match(/<path [^>]*class="sk-annot"/g) ?? []).length;

  it("writes a note with an arrow to its point", () => {
    const { body } = renderChart(
      { ...def, notes: [{ row: 1, series: 1, text: "beat it" }] },
      BLOG
    );
    expect(annots(body)).toEqual(["beat it"]);
    // A curve and the two strokes of its arrowhead
    expect(leaders(body)).toBe(3);
  });

  it("finds a row by its label, and points between rows at a fraction", () => {
    const line: ChartDef = { ...def, chart: "line" };
    expect(
      annots(
        renderChart({ ...line, notes: [{ row: "Q3", text: "here" }] }, BLOG)
          .body
      )
    ).toEqual(["here"]);
    expect(
      annots(
        renderChart(
          { ...line, notes: [{ row: 1.5, value: 25, text: "cross" }] },
          BLOG
        ).body
      )
    ).toEqual(["cross"]);
  });

  it("is drawn on every chart kind, sideways too", () => {
    for (const chart of ["grouped-bar", "stacked-bar", "line"] as const) {
      for (const horizontal of chart === "line" ? [false] : [false, true]) {
        const { body } = renderChart(
          {
            ...def,
            chart,
            horizontal,
            notes: [{ row: 0, series: 1, text: "n" }],
          },
          BLOG
        );
        expect(annots(body), `${chart} ${horizontal}`).toEqual(["n"]);
      }
    }
  });

  it("leaves out a note pointing at an empty cell", () => {
    const { body } = renderChart(
      {
        ...def,
        rows: [{ label: "a", values: [null, 2] }],
        notes: [{ row: 0, text: "nothing here" }],
      },
      BLOG
    );
    expect(annots(body)).toEqual([]);
  });

  it("stretches the axis to a note's own value", () => {
    const { body } = renderChart(
      { ...def, notes: [{ row: 0, value: 90, text: "way up" }] },
      BLOG
    );
    expect(Math.max(...ticks(body).map(Number))).toBeGreaterThanOrEqual(90);
  });

  it("changes nothing else, and is deterministic", () => {
    const plain = renderChart(def, BLOG).body;
    const noted = renderChart(
      { ...def, notes: [{ row: 0, text: "n" }] },
      BLOG
    ).body;
    // Take away the note's text and strokes and the chart is untouched
    const stripped = noted
      .replace(/<text [^>]*class="sk-annot"[^>]*>[^<]*<\/text>/g, "")
      .replace(/<g>(?:<path [^>]*class="sk-annot"[^>]*\/>)+<\/g>/g, "");
    expect(stripped).toBe(plain);
    expect(renderChart({ ...def, notes: [] }, BLOG).body).toBe(plain);
    expect(
      renderChart({ ...def, notes: [{ row: 0, text: "n" }] }, BLOG).body
    ).toBe(noted);
  });

  it("refuses notes it can't place", () => {
    const bad = [
      { notes: "x" },
      { notes: [{ text: "no row" }] },
      { notes: [{ row: 9, text: "past the end" }] },
      { notes: [{ row: -1, text: "before" }] },
      { notes: [{ row: "Q9", text: "no such label" }] },
      { notes: [{ row: 0, series: 2, text: "no such series" }] },
      { notes: [{ row: 0, text: "  " }] },
      { notes: [{ row: 0, value: "3", text: "x" }] },
      { notes: Array.from({ length: 51 }, () => ({ row: 0, text: "x" })) },
      { chart: "line", scale: "log", notes: [{ row: 0, value: 0, text: "x" }] },
    ];
    for (const extra of bad) {
      expect(
        () => renderChart({ ...def, ...extra } as ChartDef, BLOG),
        JSON.stringify(extra).slice(0, 80)
      ).toThrow(/Chart definition/);
    }
  });
});

describe("donuts and waffles", () => {
  const rule: ChartDef = {
    v: 2,
    chart: "waffle",
    series: ["Everyone"],
    rows: [
      { label: "Creators", values: [1] },
      { label: "Contributors", values: [9] },
      { label: "Lurkers", values: [90] },
    ],
    seed: 3,
  };

  it("shares a hundred cells exactly, by largest remainder", () => {
    expect(cellCounts([1, 9, 90])).toEqual([1, 9, 90]);
    expect(cellCounts([1, 1, 1])).toEqual([34, 33, 33]);
    expect(
      cellCounts([4.5, 3, 3, 1.5, 1.5, 10.5]).reduce((a, b) => a + b)
    ).toBe(100);
    expect(cellCounts([0, null, 5])).toEqual([0, 0, 100]);
    expect(cellCounts([0, 0])).toEqual([0, 0]);
  });

  it("draws a waffle of a hundred cells in the parts' colours", () => {
    const { body, slots } = renderChart(rule, BLOG);
    expect(body.match(/<g class="sk-slice">/g)).toHaveLength(1);
    const cells = (c: number) =>
      (
        body.match(new RegExp(`class="sk-c${c}" fill="currentColor"`, "g")) ??
        []
      ).length;
    // Solid cells: one fill path each
    expect([cells(0), cells(1), cells(2)]).toEqual([1, 9, 90]);
    // A slot per part, with its outline to hover
    expect(slots.map((s) => s.label)).toEqual([
      "Creators",
      "Contributors",
      "Lurkers",
    ]);
    expect(slots[0].d).toMatch(/^M[^Z]+Z$/);
    expect(slots[2].d!.match(/Z/g)).toHaveLength(90);
  });

  it("draws a donut's slices with their shares, and one per series", () => {
    const donut = { ...rule, chart: "donut" as const };
    const { body } = renderChart(donut, BLOG);
    expect(ticks(body)).toEqual(["9%", "90%"]);
    const two = renderChart(
      {
        ...donut,
        series: ["Then", "Now"],
        rows: rule.rows.map((r) => ({ ...r, values: [r.values[0], 30] })),
      },
      BLOG
    );
    expect(two.body.match(/<g class="sk-slice">/g)).toHaveLength(2);
    expect(two.body).toContain(">Then</text>");
    expect(two.body).toContain(">Now</text>");
  });

  it("draws an empty ring for a whole of nothing", () => {
    const { body, slots } = renderChart(
      { ...rule, chart: "donut", rows: [{ label: "a", values: [0] }] },
      BLOG
    );
    expect(body).toContain('class="sk-slice"');
    expect(slots[0].d).toBe("");
  });

  it("draws a negative part as nothing, and refuses options that need an axis", () => {
    const negative = renderChart(
      { ...rule, rows: [...rule.rows, { label: "Owed", values: [-5] }] },
      BLOG
    );
    expect(negative.slots.at(-1)!.d).toBe("");
    const bad = [
      { horizontal: true },
      { cumulative: true },
      { target: { value: 5 } },
      { notes: [{ row: 0, text: "x" }] },
      { scale: "log" },
    ];
    for (const chart of ["donut", "waffle"] as const) {
      for (const extra of bad) {
        expect(
          () => renderChart({ ...rule, chart, ...extra } as ChartDef, BLOG),
          `${chart} ${JSON.stringify(extra)}`
        ).toThrow(/Chart definition/);
      }
    }
  });

  it("draws the same as last time", () => {
    for (const chart of ["donut", "waffle"] as const) {
      expect(renderChart({ ...rule, chart }, BLOG).body).toMatchSnapshot(chart);
    }
  });
});

describe("fixes from the adversarial review", () => {
  const annot = (body: string) =>
    [...body.matchAll(/<text ([^>]*)class="sk-annot"[^>]*>([^<]*)</g)].map(
      (m) => ({
        y: Number(m[1].match(/y="([^"]+)"/)![1]),
        anchor: m[1].match(/text-anchor="([^"]+)"/)![1],
      })
    );
  const lineY = (body: string, cls: string) =>
    Number(
      body.match(
        new RegExp(`<path d="M[^ ]+ ([^ ]+) [^"]*" class="${cls}"`)
      )![1]
    );

  // A line chart near zero, and a chart with too many rows for slanted labels
  const nearZero: ChartDef = {
    ...def,
    v: 1,
    chart: "line",
    rows: [2, 40, 90].map((v, i) => ({ label: `r${i}`, values: [v, v] })),
  };
  const crowded: ChartDef = {
    ...def,
    v: 1,
    rows: Array.from({ length: 24 }, (_, i) => ({
      label: `Row number ${i}`,
      values: [i, i + 1],
    })),
  };

  it("draws version 1 exactly as it always has", () => {
    // Its axis pads below zero, and every slanted label is written
    expect(ticks(renderChart(nearZero, BLOG).body)[0]).toBe("-20");
    const cats = (body: string) => (body.match(/class="sk-cat"/g) ?? []).length;
    expect(cats(renderChart(crowded, BLOG).body)).toBe(24);
    expect(renderChart(nearZero, BLOG).body).toMatchSnapshot("v1 near zero");
    expect(renderChart(crowded, BLOG).body).toMatchSnapshot("v1 crowded");
    // Version 2 mends both
    expect(ticks(renderChart({ ...nearZero, v: 2 }, BLOG).body)[0]).toBe("0");
    expect(cats(renderChart({ ...crowded, v: 2 }, BLOG).body)).toBeLessThan(24);
  });

  it("thins crowded row labels on horizontal bars", () => {
    const { body } = renderChart(
      {
        ...crowded,
        v: 2,
        horizontal: true,
        rows: [...crowded.rows, ...crowded.rows],
      },
      BLOG
    );
    const ys = [
      ...body.matchAll(/<text [^>]*y="([^"]+)"[^>]*class="sk-cat"/g),
    ].map((m) => Number(m[1]));
    expect(ys.length).toBeLessThan(48);
    for (let i = 1; i < ys.length; i++) {
      expect(ys[i] - ys[i - 1]).toBeGreaterThanOrEqual(11);
    }
  });

  it("keeps a horizontal target's label inside the drawing, with no title", () => {
    const { body } = renderChart(
      {
        ...def,
        horizontal: true,
        target: { value: 29, label: "Goal for the whole year" },
      },
      { ...BLOG, width: 480 }
    );
    const [label] = annot(body);
    // Its top is below the drawing's top edge, and it ends at the line
    expect(label.y - 13).toBeGreaterThanOrEqual(0);
    expect(label.anchor).toBe("end");
  });

  it("puts a target's label below a stack that passes it", () => {
    const stacked: ChartDef = {
      ...def,
      chart: "stacked-bar",
      rows: [{ label: "a", values: [30, 30] }],
      target: { value: 50, label: "Goal" },
    };
    const { body } = renderChart(stacked, BLOG);
    expect(annot(body)[0].y).toBeGreaterThan(lineY(body, "sk-target"));
  });

  it("never sets a target's label down on the axis", () => {
    const { body } = renderChart(
      {
        ...def,
        rows: [100, 200, 400].map((v, i) => ({
          label: `r${i}`,
          values: [v, v],
        })),
        target: { value: 5, label: "Minimum" },
      },
      BLOG
    );
    expect(annot(body)[0].y).toBeLessThan(lineY(body, "sk-target"));
  });

  it("refuses log values too small to take a log of", () => {
    expect(() =>
      renderChart(
        {
          ...def,
          chart: "line",
          scale: "log",
          rows: [{ label: "a", values: [1e-305, 1] }],
        },
        BLOG
      )
    ).toThrow(/at least 1e-300/);
    // Nearer 0 than any normal number, a line's value is drawn as 0
    expect(() =>
      renderChart(
        {
          ...def,
          chart: "line",
          scale: "log",
          rows: [{ label: "a", values: [1e-323, 1] }],
        },
        BLOG
      )
    ).toThrow(/above 0/);
  });
});

describe("timelines", () => {
  const life: ChartDef = {
    v: 2,
    chart: "timeline",
    yLabel: "Age",
    series: ["Until"],
    rows: [
      { label: "Learning", values: [25] },
      { label: "Productive", values: [50] },
      { label: "Retired", values: [75] },
      { label: "Renunciation", values: [100] },
    ],
    seed: 4,
  };

  it("reads one column as consecutive ends, two as starts and ends", () => {
    expect(spansOf(readChartDef(life)).map((s) => [s.from, s.to])).toEqual([
      [0, 25],
      [25, 50],
      [50, 75],
      [75, 100],
    ]);
    const given = readChartDef({
      ...life,
      series: ["From", "To"],
      rows: [
        { label: "a", values: [3, 1] },
        { label: "gap", values: [null, 4] },
        { label: "b", values: [5, 9] },
      ],
    });
    // Ends either way round; a row with a gap draws nothing
    expect(spansOf(given).map((s) => [s.row, s.from, s.to])).toEqual([
      [0, 1, 3],
      [2, 5, 9],
    ]);
  });

  it("draws each span in a band, named inside, with a slot per row", () => {
    const { body, slots } = renderChart(life, BLOG);
    expect(body.match(/<g class="sk-band">/g)).toHaveLength(1);
    for (const r of life.rows) expect(body).toContain(`>${r.label}</text>`);
    expect(slots.map((s) => s.label)).toEqual(life.rows.map((r) => r.label));
    // Consecutive spans meet
    for (let i = 1; i < slots.length; i++) {
      expect(slots[i].x).toBeCloseTo(slots[i - 1].x + slots[i - 1].width, 0);
    }
  });

  it("puts tracks in lanes, named down the left", () => {
    const { body, slots } = renderChart(
      {
        ...life,
        series: ["From", "To"],
        rows: [
          { label: "undergrad", values: [2010, 2014], track: "Work" },
          { label: "atheistic", values: [2010, 2016], track: "Belief" },
          { label: "a startup", values: [2014, 2020], track: "Work" },
        ],
      },
      BLOG
    );
    expect(body).toContain(">Work</text>");
    expect(body).toContain(">Belief</text>");
    // Same lane, same height; another lane, another
    expect(slots[0].top).toBe(slots[2].top);
    expect(slots[1].top).not.toBe(slots[0].top);
    // Years read as years
    expect(ticks(body)).toContain("2014");
    expect(ticks(body)).not.toContain("2,014");
  });

  it("marks a level target as now, and refuses what doesn't apply", () => {
    const { body } = renderChart(
      { ...life, target: { value: 25, label: "You are here" } },
      BLOG
    );
    expect(body).toContain('class="sk-target"');
    expect(body).toContain(">You are here</text>");
    for (const extra of [
      { target: { value: 5, as: "pace" } },
      { notes: [{ row: 0, text: "x" }] },
      { cumulative: true },
      { horizontal: true },
    ]) {
      expect(
        () => renderChart({ ...life, ...extra } as ChartDef, BLOG),
        JSON.stringify(extra)
      ).toThrow(/Chart definition/);
    }
    // A track is for timelines only, and a timeline needs v: 2
    expect(() =>
      renderChart(
        { ...def, rows: [{ label: "a", values: [1, 2], track: "x" }] },
        BLOG
      )
    ).toThrow(/timelines/);
    expect(() => renderChart({ ...life, v: 1 }, BLOG)).toThrow(/needs "v": 2/);
  });

  it("draws the same as last time", () => {
    expect(renderChart(life, BLOG).body).toMatchSnapshot("timeline");
  });
});

describe("fixes from the second review", () => {
  it("reads null as not given in version 1, as main always did", () => {
    const plain = renderChart({ ...def, v: 1 }, BLOG).body;
    for (const extra of [
      { target: null },
      { scale: null },
      { notes: null },
      { horizontal: null },
      { cumulative: null },
    ]) {
      expect(
        renderChart({ ...def, v: 1, ...extra } as unknown as ChartDef, BLOG)
          .body,
        JSON.stringify(extra)
      ).toBe(plain);
    }
  });

  it("draws a line through values nearer 0 than any normal number", () => {
    expect(() =>
      renderChart(
        {
          ...def,
          chart: "line",
          rows: [{ label: "a", values: [1e-320, 3e-320] }],
        },
        BLOG
      )
    ).not.toThrow();
  });

  it("points a note between rows at the line as drawn, on a log axis too", () => {
    const log: ChartDef = {
      ...def,
      chart: "line",
      scale: "log",
      series: ["A"],
      rows: [
        { label: "a", values: [1] },
        { label: "b", values: [10000] },
      ],
    };
    const at = (notes: ChartDef["notes"]) =>
      renderChart({ ...log, notes }, BLOG).body;
    // Halfway along a log line is 100, not 5000.5
    expect(at([{ row: 0.5, text: "mid" }])).toBe(
      at([{ row: 0.5, value: 100, text: "mid" }])
    );
  });

  it("cuts a note too long for the plot, and keeps it inside", () => {
    const { body, width } = renderChart(
      { ...def, notes: [{ row: 1, text: "x".repeat(80) }] },
      BLOG
    );
    const m = body.match(
      /<text x="([^"]+)"[^>]*text-anchor="([^"]+)"[^>]*class="sk-annot"[^>]*>([^<]*)</
    )!;
    const [x, anchor, text] = [Number(m[1]), m[2], m[3]];
    expect(text.endsWith("…")).toBe(true);
    const w = Array.from(text).length * 13 * 0.6;
    const left = anchor === "end" ? x - w : x;
    expect(left).toBeGreaterThanOrEqual(0);
    expect(left + w).toBeLessThanOrEqual(width);
  });

  it("keeps donut share labels inside the drawing", () => {
    for (const wholes of [4, 6]) {
      const { body, width } = renderChart(
        {
          v: 2,
          chart: "donut",
          series: Array.from({ length: wholes }, (_, i) => `W${i}`),
          rows: [25, 50, 25].map((v, i) => ({
            label: `p${i}`,
            values: Array.from({ length: wholes }, () => v),
          })),
        },
        BLOG
      );
      const xs = [
        ...body.matchAll(/<text x="([^"]+)"[^>]*class="fig-axis"/g),
      ].map((m) => Number(m[1]));
      for (const x of xs) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(width);
      }
    }
  });

  it("draws an empty waffle as its empty grid", () => {
    const { body } = renderChart(
      {
        v: 2,
        chart: "waffle",
        series: ["A"],
        rows: [{ label: "a", values: [0] }],
      },
      BLOG
    );
    expect((body.match(/<g><path[^>]*class="sk-ink"/g) ?? []).length).toBe(100);
  });
});
