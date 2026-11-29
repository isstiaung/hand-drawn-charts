import { describe, expect, it } from "vitest";
import type { ChartDef } from "./def";
import { logTickFormatter, placeUnit } from "./format";
import { fitTitle, renderChart, type RenderOptions } from "./render";

// How the blog calls it, in its own CSS
const BLOG: RenderOptions = {
  palette: "classes",
  title: false,
  legend: false,
  fontSize: { tick: 10, category: 11, axisTitle: 13 },
};
// How the blog's previews were drawn: the editor's look, a little wider
const WIDE: RenderOptions = {
  palette: "classes",
  charWidth: 0.65,
  width: 560,
  height: 320,
};

interface Text {
  x: number;
  y: number;
  anchor: string;
  size: number;
  transform: string | null;
  className: string | null;
  content: string;
}

/** Every text element, with where it's written */
function texts(body: string): Text[] {
  return [...body.matchAll(/<text([^>]*)>([^<]*)<\/text>/g)].map((m) => {
    const attr = (name: string) =>
      m[1].match(new RegExp(` ${name}="([^"]*)"`))?.[1] ?? null;
    return {
      x: Number(attr("x")),
      y: Number(attr("y")),
      anchor: attr("text-anchor") ?? "start",
      size: Number(attr("font-size")),
      transform: attr("transform"),
      className: attr("class"),
      content: m[2],
    };
  });
}

/** A text's box, its letters estimated at 0.6 of its size */
function box(t: Text): [number, number, number, number] {
  const width = Array.from(t.content).length * t.size * 0.6;
  const left =
    t.anchor === "end"
      ? t.x - width
      : t.anchor === "middle"
        ? t.x - width / 2
        : t.x;
  return [left, t.y - t.size * 0.8, left + width, t.y + t.size * 0.25];
}

const overlaps = (a: number[], b: number[]) =>
  Math.min(a[2], b[2]) > Math.max(a[0], b[0]) &&
  Math.min(a[3], b[3]) > Math.max(a[1], b[1]);

const tickLabels = (body: string) =>
  [...body.matchAll(/class="fig-axis"[^>]*>([^<]*)</g)].map((m) => m[1]);

describe("version 3", () => {
  it("keeps unitBefore to version 3, and older versions as they were", () => {
    const base: ChartDef = {
      chart: "grouped-bar",
      series: ["a"],
      rows: [{ label: "x", values: [12000] }],
      unit: "$",
    };
    for (const v of [1, 2]) {
      expect(() => renderChart({ ...base, v, unitBefore: true })).toThrow(
        /"unitBefore" needs "v": 3/
      );
      // Older versions still write the unit after, unspaced
      expect(tickLabels(renderChart({ ...base, v }, BLOG).body)).toContain(
        "12K$"
      );
    }
    expect(tickLabels(renderChart({ ...base, v: 3 }, BLOG).body)).toContain(
      "$12K"
    );
    expect(() =>
      renderChart({ ...base, v: 3, unitBefore: "yes" as unknown as boolean })
    ).toThrow(/"unitBefore" must be true or false/);
  });

  it("places units as they're read", () => {
    expect(placeUnit("INR", false)("60K")).toBe("60K INR");
    expect(placeUnit("books", false)("80")).toBe("80 books");
    expect(placeUnit("%", false)("50")).toBe("50%");
    expect(placeUnit("°C", false)("20")).toBe("20°C");
    expect(placeUnit("x", false)("3")).toBe("3x");
    // A space given is kept as given
    expect(placeUnit(" km", false)("5")).toBe("5 km");
    expect(placeUnit("$", true)("10K")).toBe("$10K");
    expect(placeUnit("$", true)("-5K")).toBe("-$5K");
    expect(placeUnit("INR", true)("60K")).toBe("INR 60K");
    expect(placeUnit("", true)("7")).toBe("7");
  });

  it("puts a currency sign first by default, and unitBefore overrides it", () => {
    const def = (unit: string, unitBefore?: boolean): ChartDef => ({
      v: 3,
      chart: "line",
      series: ["a"],
      rows: [
        { label: "0", values: [0] },
        { label: "1", values: [60000] },
      ],
      unit,
      ...(unitBefore === undefined ? {} : { unitBefore }),
    });
    expect(tickLabels(renderChart(def("€"), BLOG).body)).toContain("€60K");
    expect(tickLabels(renderChart(def("US$"), BLOG).body)).toContain("US$60K");
    expect(tickLabels(renderChart(def("INR"), BLOG).body)).toContain("60K INR");
    expect(tickLabels(renderChart(def("INR", true), BLOG).body)).toContain(
      "INR 60K"
    );
    expect(tickLabels(renderChart(def("$", false), BLOG).body)).toContain(
      "60K$"
    );
  });

  it("writes tiny log ticks as decimals down to a billionth", () => {
    expect(logTickFormatter("%", 3)(1e-7)).toBe("0.0000001%");
    expect(logTickFormatter("", 3)(1e-9)).toBe("0.000000001");
    expect(logTickFormatter("", 3)(1e-10)).toBe("1e-10");
    expect(logTickFormatter("", 2)(1e-7)).toBe("1e-7");
    const chance: ChartDef = {
      v: 3,
      chart: "line",
      scale: "log",
      unit: "%",
      series: ["p"],
      rows: [
        { label: "1", values: [50] },
        { label: "30", values: [1e-7] },
      ],
    };
    const labels = tickLabels(renderChart(chance, BLOG).body);
    expect(labels.some((l) => l.includes("e-"))).toBe(false);
    expect(labels).toContain("0.0000001%");
  });

  it("ticks counts in whole numbers", () => {
    const verses: ChartDef = {
      v: 3,
      chart: "grouped-bar",
      series: ["Verses"],
      rows: [1, 3, 2, 2, 0, 1].map((n, i) => ({
        label: `${i + 1}`,
        values: [n],
      })),
    };
    expect(tickLabels(renderChart(verses, BLOG).body)).toEqual([
      "0",
      "1",
      "2",
      "3",
    ]);
    expect(tickLabels(renderChart({ ...verses, v: 2 }, BLOG).body)).toContain(
      "0.5"
    );
    // Fractions still get fractional ticks
    const halves = {
      ...verses,
      rows: [
        { label: "a", values: [1.5] },
        { label: "b", values: [2.5] },
      ],
    };
    expect(tickLabels(renderChart(halves, BLOG).body)).toContain("0.5");
  });

  it("names every sideways row, smaller where rows are close", () => {
    const chapters: ChartDef = {
      v: 3,
      chart: "grouped-bar",
      horizontal: true,
      series: ["Verses"],
      rows: Array.from({ length: 18 }, (_, i) => ({
        label: `Chapter ${i + 1}`,
        values: [i % 3],
      })),
    };
    const named = (body: string) =>
      texts(body).filter((t) => t.content.startsWith("Chapter"));
    const v3 = named(renderChart(chapters, WIDE).body);
    expect(v3).toHaveLength(18);
    expect(v3[0].size).toBeLessThan(14);
    expect(v3[0].size).toBeGreaterThanOrEqual(8);
    // Version 2 named every other one
    expect(named(renderChart({ ...chapters, v: 2 }, WIDE).body)).toHaveLength(
      9
    );
  });

  it("lays upright labels flat whenever they fit", () => {
    const numbered: ChartDef = {
      v: 3,
      chart: "grouped-bar",
      series: ["Verses"],
      rows: Array.from({ length: 18 }, (_, i) => ({
        label: String(i + 1),
        values: [i % 3],
      })),
    };
    const labels = (body: string) =>
      texts(body).filter((t) => t.className === "sk-cat");
    const flat = labels(renderChart(numbered, { ...WIDE, width: 480 }).body);
    expect(flat.map((t) => t.content)).toEqual(
      numbered.rows.map((r) => r.label)
    );
    expect(flat.every((t) => t.transform === null)).toBe(true);
    // Too long to lie flat, they still slant
    const long = {
      ...numbered,
      rows: numbered.rows.map((r) => ({ ...r, label: `Chapter ${r.label}` })),
    };
    expect(renderChart(long, WIDE).body).toContain("rotate(-30");
  });

  it("keeps notes and a target's label clear of each other", () => {
    // The blog's 2019 goals chart: the note and the target's label overprinted
    const goals: ChartDef = {
      v: 3,
      chart: "line",
      unit: "%",
      series: ["2019", "2018"],
      rows: [
        { label: "End of Q1", values: [23.93, 25.18] },
        { label: "End of Q2", values: [42.46, 50.08] },
        { label: "End of Q3", values: [68.14, 76.77] },
        { label: "End of the year", values: [81.27, 91.19] },
      ],
      target: { value: 100, label: "25% a quarter", as: "pace" },
      notes: [
        { row: "End of Q2", text: "7.54% below" },
        { row: "End of Q3", text: "6.86% below" },
        { row: "End of the year", text: "81.27% vs 91.19%" },
      ],
    };
    for (const opts of [WIDE, { ...WIDE, width: 480 }, BLOG]) {
      const written = texts(renderChart(goals, opts).body).filter((t) =>
        /below|vs|quarter/.test(t.content)
      );
      expect(written).toHaveLength(4);
      for (let i = 0; i < written.length; i++) {
        for (let j = i + 1; j < written.length; j++) {
          expect(
            overlaps(box(written[i]), box(written[j])),
            `${written[i].content} / ${written[j].content}`
          ).toBe(false);
        }
      }
    }
  });

  it("writes a target's label over the marks, with a halo, where it crosses fewest", () => {
    const streak: ChartDef = {
      v: 3,
      chart: "grouped-bar",
      series: ["Books"],
      rows: [2, 3, 17, 9, 10, 3, 2, 4, 3, 2, 9, 6, 8, 3, 1].map((n, i) => ({
        label: `M${i + 1}`,
        values: [n],
      })),
      target: { value: 1, label: "the streak's rule" },
    };
    // The halo is the editor's ("app"); the blog's CSS paints its own
    const body = renderChart(streak, { ...WIDE, palette: "app" }).body;
    const label =
      body.indexOf("the streak&#39;s rule") >= 0
        ? body.indexOf("the streak&#39;s rule")
        : body.indexOf("the streak's rule");
    // After the bars, so it reads over them
    expect(label).toBeGreaterThan(body.lastIndexOf('stroke-width="1.5"'));
    expect(body.slice(body.lastIndexOf("<text", label), label)).toContain(
      'paint-order="stroke"'
    );
  });

  it("gives a timeline's overlapping spans rows of their own in their lane", () => {
    const companies: ChartDef = {
      v: 3,
      chart: "timeline",
      series: ["start", "end"],
      rows: [
        { label: "Dalda", values: [1937, 2003] },
        { label: "MoserBaer", values: [1983, 2018] },
        { label: "Ask Jeeves", values: [1995, 2010] },
        { label: "Jawbone", values: [2008, 2017] },
      ],
    };
    const tops = (d: ChartDef) =>
      renderChart(d, WIDE).slots.map((s) => Math.round(s.top));
    const [dalda, moser, jeeves, jawbone] = tops(companies);
    expect(new Set([dalda, moser, jeeves]).size).toBe(3);
    // Jawbone starts after Dalda ends, so shares its row
    expect(jawbone).toBe(dalda);
    // Version 2 drew them all in one row, over each other
    expect(new Set(tops({ ...companies, v: 2 })).size).toBe(1);
  });

  it("writes a span's name beside it when it won't fit inside, else drops it", () => {
    const claims: ChartDef = {
      v: 3,
      chart: "timeline",
      series: ["from", "to"],
      rows: [
        {
          label: "a long claim about smell",
          track: "IBM",
          values: [2012, 2018],
        },
        { label: "a prank", track: "Google Nose", values: [2013, 2014] },
        { label: "stopped search", track: "Squeezed", values: [2013.9, 2014] },
        { label: "boxed in", track: "Squeezed", values: [2012, 2013.9] },
        { label: "hemmed", track: "Squeezed", values: [2014, 2023] },
      ],
    };
    const written = texts(renderChart(claims, WIDE).body).map((t) => t.content);
    expect(written).toContain("a prank");
    // Nothing that shows fewer than three letters
    expect(written.filter((t) => /^.{0,2}…$/u.test(t))).toEqual([]);
    expect(written.some((t) => t.startsWith("st"))).toBe(false);
  });

  it("writes years as years, mid-year ones too", () => {
    const halves: ChartDef = {
      v: 3,
      chart: "timeline",
      series: ["from", "to"],
      rows: [
        { label: "A", values: [2013.5, 2014.25] },
        { label: "B", values: [2014, 2014.75] },
      ],
    };
    const labels = tickLabels(renderChart(halves, WIDE).body);
    expect(labels.length).toBeGreaterThan(1);
    expect(labels.some((l) => l.includes(","))).toBe(false);
    expect(tickLabels(renderChart({ ...halves, v: 2 }, WIDE).body)).toContain(
      "2,014"
    );
  });

  it("fits a long axis title: smaller, then on two lines, then cut", () => {
    const measure = (texts: string[], size: number) =>
      texts.map((t) => Array.from(t).length * size * 0.6);
    expect(fitTitle("Short", 16, 300, measure, true)).toEqual({
      lines: ["Short"],
      size: 16,
    });
    const shrunk = fitTitle("x".repeat(33), 16, 300, measure, true);
    expect(shrunk.lines).toHaveLength(1);
    expect(shrunk.size).toBeLessThan(16);
    const long = "Washes a week (Norwegian family of four, from a survey)";
    const wrapped = fitTitle(long, 16, 300, measure, true);
    expect(wrapped.lines).toHaveLength(2);
    expect(wrapped.lines.join(" ")).toBe(long);
    for (const line of wrapped.lines) {
      expect(measure([line], wrapped.size)[0]).toBeLessThanOrEqual(300);
    }
    const cut = fitTitle(long, 16, 300, measure, false);
    expect(cut.lines).toHaveLength(1);
    expect(cut.lines[0].endsWith("…")).toBe(true);

    const washes: ChartDef = {
      v: 3,
      chart: "grouped-bar",
      yLabel: long,
      series: ["Washes"],
      rows: [
        { label: "1960", values: [2] },
        { label: "2000", values: [8] },
      ],
    };
    const titles = texts(renderChart(washes, WIDE).body).filter(
      (t) => t.transform === "rotate(-90)"
    );
    expect(titles.map((t) => t.content).join(" ")).toBe(long);
    expect(titles).toHaveLength(2);
  });

  it("draws lines by hand: a stroke per stretch, scribbled dots", () => {
    const line: ChartDef = {
      v: 3,
      chart: "line",
      series: ["a"],
      rows: [
        { label: "Q1", values: [24] },
        { label: "Q2", values: [50] },
        { label: "Q3", values: [77] },
      ],
      seed: 7,
    };
    const body = renderChart(line, BLOG).body;
    // Dots are hatched (their fill drawn as strokes), not solid
    expect(body).toContain('class="sk-c0"');
    expect(body).toMatchSnapshot("v3 line");
    // Roughness 0 draws it clean: the same twice, and no wobble
    const clean = renderChart({ ...line, roughness: 0 }, BLOG).body;
    expect(clean).toBe(renderChart({ ...line, roughness: 0 }, BLOG).body);
  });

  it("draws the blog's charts in its palette as it did when version 3 shipped", () => {
    const charts: ChartDef[] = [
      {
        v: 3,
        chart: "grouped-bar",
        horizontal: true,
        unit: "$",
        xLabel: "Cost",
        series: ["US$"],
        rows: [
          { label: "Weekend project", values: [1200] },
          { label: "MVP", values: [500] },
          { label: "SaaS", values: [10000] },
        ],
        target: { value: 5000, label: "a year's budget" },
      },
      {
        v: 3,
        chart: "timeline",
        series: ["from", "to"],
        rows: [
          { label: "Dalda", values: [1937, 2003] },
          { label: "MoserBaer", values: [1983, 2018] },
          { label: "Jawbone", values: [2008, 2017] },
        ],
      },
    ];
    charts.forEach((d, i) =>
      expect(renderChart(d, BLOG).body).toMatchSnapshot(`v3 ${i}`)
    );
  });
});
