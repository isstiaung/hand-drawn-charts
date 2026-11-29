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

const tickLabels = (body: string) =>
  [...body.matchAll(/class="fig-axis"[^>]*>([^<]*)</g)].map((m) => m[1]);

interface Note {
  lines: string[];
  box: [number, number, number, number];
  /** Every coordinate in the arrow's paths */
  arrow: [number, number][];
}

/** Each note's text (its lines) and the arrow drawn after it */
function notes(body: string, size: number, letter: number): Note[] {
  const parts = [
    ...body.matchAll(
      /<text x="([\d.-]+)" y="([\d.-]+)" text-anchor="(\w+)" class="sk-annot"[^>]*>([^<]*)<\/text>|<path d="([^"]*)" class="sk-annot"/g
    ),
  ];
  const found: Note[] = [];
  let current: (Note & { anchor: string; x: number }) | null = null;
  for (const m of parts) {
    if (m[4] !== undefined) {
      const [x, y, anchor, text] = [Number(m[1]), Number(m[2]), m[3], m[4]];
      if (!current || current.arrow.length > 0 || current.x !== x) {
        current = {
          lines: [],
          box: [0, y - size * 0.8, 0, 0],
          arrow: [],
          anchor,
          x,
        };
        found.push(current);
      }
      current.lines.push(text);
      const width =
        Math.max(...current.lines.map((l) => Array.from(l).length)) *
        size *
        letter;
      const left =
        anchor === "end" ? x - width : anchor === "middle" ? x - width / 2 : x;
      current.box = [left, current.box[1], left + width, y + size * 0.25];
    } else if (current) {
      const nums = m[5].match(/-?[\d.]+/g)!.map(Number);
      for (let k = 0; k + 1 < nums.length; k += 2)
        current.arrow.push([nums[k], nums[k + 1]]);
    }
  }
  return found;
}

describe("version 4", () => {
  it("keeps min and max to version 4, and checks them", () => {
    const base: ChartDef = {
      chart: "line",
      series: ["a"],
      rows: [
        { label: "x", values: [3] },
        { label: "y", values: [7] },
      ],
    };
    for (const v of [1, 2, 3]) {
      expect(() => renderChart({ ...base, v, max: 10 })).toThrow(
        /"max" needs "v": 4/
      );
    }
    expect(() => renderChart({ ...base, v: 4, min: 5, max: 5 })).toThrow(
      /less than "max"/
    );
    expect(() =>
      renderChart({ ...base, v: 4, max: "10" as unknown as number })
    ).toThrow(/"max" must be a number/);
    expect(() =>
      renderChart({ ...base, v: 4, chart: "donut", max: 10 })
    ).toThrow(/doesn't apply to a donut/);
    expect(() => renderChart({ ...base, v: 4, scale: "log", min: 0 })).toThrow(
      /"min" above 0/
    );
  });

  it("runs the value axis to min and max, and on to any value beyond", () => {
    const ratings: ChartDef = {
      v: 4,
      chart: "grouped-bar",
      series: ["Stars"],
      rows: [
        { label: "a", values: [3] },
        { label: "b", values: [4] },
      ],
      max: 5,
    };
    expect(tickLabels(renderChart(ratings, BLOG).body).at(-1)).toBe("5");
    const over = { ...ratings, rows: [{ label: "a", values: [7] }] };
    expect(
      Number(tickLabels(renderChart(over, BLOG).body).at(-1))
    ).toBeGreaterThanOrEqual(6);
  });

  it("stops an axis of percentages at 100% when the data does", () => {
    const goals: ChartDef = {
      v: 4,
      chart: "line",
      unit: "%",
      series: ["Done"],
      rows: [
        { label: "Q1", values: [23.9] },
        { label: "Q4", values: [91.2] },
      ],
      target: { value: 100, as: "pace" },
    };
    expect(tickLabels(renderChart(goals, BLOG).body).at(-1)).toBe("100%");
    expect(tickLabels(renderChart({ ...goals, v: 3 }, BLOG).body).at(-1)).toBe(
      "120%"
    );
    // Past 100, the axis goes past it too
    const over = { ...goals, rows: [{ label: "Q1", values: [130] }] };
    expect(tickLabels(renderChart(over, BLOG).body).at(-1)).not.toBe("100%");
  });

  it("writes a word unit once, on the last tick, and a sign on every one", () => {
    const books: ChartDef = {
      v: 4,
      chart: "line",
      unit: "books",
      series: ["Read"],
      rows: [
        { label: "Jan", values: [6] },
        { label: "Dec", values: [68] },
      ],
    };
    const labels = tickLabels(renderChart(books, BLOG).body);
    expect(labels.at(-1)).toMatch(/^\d+ books$/);
    expect(labels.slice(0, -1).every((l) => /^\d+$/.test(l))).toBe(true);
    expect(
      tickLabels(renderChart({ ...books, v: 3 }, BLOG).body).every((l) =>
        l.endsWith(" books")
      )
    ).toBe(true);
    for (const unit of ["%", "$"]) {
      const each = tickLabels(renderChart({ ...books, unit }, BLOG).body);
      expect(each.every((l) => l.includes(unit))).toBe(true);
    }
  });

  it("lets unitTicks put the unit on every tick, or only the last", () => {
    const books: ChartDef = {
      v: 4,
      chart: "grouped-bar",
      unit: "books",
      series: ["Read"],
      rows: [
        { label: "2018", values: [52] },
        { label: "2019", values: [68] },
      ],
    };
    const every = tickLabels(
      renderChart({ ...books, unitTicks: "all" }, BLOG).body
    );
    expect(every.every((l) => l.endsWith(" books"))).toBe(true);
    const lastPercent = tickLabels(
      renderChart({ ...books, unit: "%", unitTicks: "last" }, BLOG).body
    );
    expect(lastPercent.at(-1)).toMatch(/%$/);
    expect(lastPercent.slice(0, -1).some((l) => l.includes("%"))).toBe(false);
    expect(() =>
      renderChart({ ...books, unitTicks: "top" as "last" }, BLOG)
    ).toThrow(/isn't "last" or "all"/);
    expect(() => renderChart({ ...books, v: 3, unitTicks: "all" })).toThrow(
      /"unitTicks" needs "v": 4/
    );
  });

  it("starts and ends a timeline's axis close to its spans", () => {
    const companies: ChartDef = {
      v: 4,
      chart: "timeline",
      series: ["start", "end"],
      rows: [
        { label: "Dalda", values: [1937, 2003] },
        { label: "Luv it", values: [2016, 2019] },
      ],
    };
    const first = (d: ChartDef) =>
      Number(tickLabels(renderChart(d, BLOG).body)[0]);
    expect(first(companies)).toBe(1940);
    expect(first({ ...companies, v: 3 })).toBe(1920);
    // The span starts on the drawing near the axis's start
    const slot = renderChart(companies, BLOG).slots[0];
    const axisLeft = renderChart({ ...companies, v: 3 }, BLOG).slots[0].x;
    expect(slot.x - axisLeft).toBeLessThan(40);
  });

  it("wraps a long note, and its arrow never crosses its text", () => {
    const posts: ChartDef = {
      v: 4,
      chart: "line",
      series: ["posts"],
      rows: [0, 1, 1, 1, 1, 4, 0, 3, 0, 1].map((n, i) => ({
        label: [
          "Jan",
          "Feb",
          "Mar",
          "Apr",
          "May",
          "Jun",
          "Jul",
          "Aug",
          "Sep",
          "Oct",
        ][i],
        values: [n],
      })),
      cumulative: true,
      target: { value: 12, label: "one a month", as: "pace" },
      notes: [
        { row: "Sep", text: "the longest I've gone without posting" },
        { row: "Jun", text: "a burst" },
        { row: 0, text: "a slow start to the year, as usual" },
      ],
    };
    for (const width of [358, 480, 576]) {
      // The target's label is written like a note, without an arrow
      const found = notes(
        renderChart(posts, { ...BLOG, width }).body,
        15,
        0.58
      ).filter((n) => n.lines[0] !== "one a month");
      const long = found.find((n) =>
        n.lines.join(" ").startsWith("the longest")
      );
      expect(long?.lines.length, `${width}`).toBe(2);
      for (const note of found) {
        expect(note.arrow.length, note.lines.join(" ")).toBeGreaterThan(0);
        const [l, t, r, b] = note.box;
        const inside = note.arrow.filter(
          ([x, y]) => x > l + 1 && x < r - 1 && y > t + 1 && y < b - 1
        );
        expect(inside, `${note.lines.join(" ")} at ${width}`).toEqual([]);
      }
    }
  });

  it("puts a note near its point", () => {
    const goals: ChartDef = {
      v: 4,
      chart: "line",
      unit: "%",
      series: ["2019", "2018"],
      rows: [
        { label: "Q1", values: [23.93, 25.18] },
        { label: "Q2", values: [42.46, 50.08] },
        { label: "Q3", values: [68.14, 76.77] },
        { label: "Q4", values: [81.27, 91.19] },
      ],
      target: { value: 100, label: "25% a quarter", as: "pace" },
      notes: [{ row: "Q4", text: "81.27% vs 91.19%" }],
    };
    const { body, slots } = renderChart(goals, BLOG);
    const [note] = notes(body, 15, 0.58);
    const q4 = slots[3].x + slots[3].width / 2;
    const [l, , r] = note.box;
    const gap = Math.max(l - q4, q4 - r, 0);
    expect(gap).toBeLessThan(60);
  });

  it("sets a pace target's label against its line", () => {
    const books: ChartDef = {
      v: 4,
      chart: "line",
      series: ["2019", "2018"],
      rows: [2, 3, 17, 9, 10, 3, 2, 4, 3, 2, 2, 8].map((n, i) => ({
        label: `M${i + 1}`,
        values: [i < 7 ? n : null, n + 1],
      })),
      cumulative: true,
      target: { value: 52, label: "52 a year", as: "pace" },
    };
    const { body } = renderChart(books, BLOG);
    const label = [
      ...body.matchAll(
        /<text x="([\d.]+)" y="([\d.]+)" text-anchor="(\w+)" class="sk-annot"[^>]*>52 a year</g
      ),
    ][0];
    const target = body.match(
      /<path d="M([\d.]+) ([\d.]+)[^"]*" class="sk-target"/
    );
    expect(label && target).toBeTruthy();
    // The pace line at the label's x: within a line or so of the text
    const path = body.match(/<path d="([^"]*)" class="sk-target"/)![1];
    const pts = [...path.matchAll(/([\d.]+) ([\d.]+)/g)].map((m) => [
      Number(m[1]),
      Number(m[2]),
    ]);
    const x = Number(label![1]);
    const near = pts.reduce((a, p) =>
      Math.abs(p[0] - x) < Math.abs(a[0] - x) ? p : a
    );
    expect(Math.abs(near[1] - Number(label![2]))).toBeLessThan(30);
  });
});
