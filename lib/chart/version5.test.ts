import { describe, expect, it } from "vitest";
import { renderChart } from "./render";
import { APP_SERIES_COLORS, appColor } from "./paint";
import type { ChartDef } from "./def";

const bars: ChartDef = {
  v: 5,
  chart: "grouped-bar",
  series: ["A", "B"],
  rows: [
    { label: "x", values: [3, 5] },
    { label: "y", values: [6, 4] },
  ],
};
const one: ChartDef = {
  ...bars,
  series: ["A"],
  rows: [
    { label: "x", values: [3] },
    { label: "y", values: [6] },
  ],
};
const [red, blue, aqua] = APP_SERIES_COLORS;
const grey = appColor("muted");
const draw = (def: unknown) => renderChart(def).body;

describe("version 5", () => {
  it("draws as version 4 when no colour is picked", () => {
    for (const chart of [
      "grouped-bar",
      "stacked-bar",
      "line",
      "donut",
      "waffle",
      "timeline",
    ] as const) {
      const def = { ...bars, chart };
      expect(draw(def)).toBe(draw({ ...def, v: 4 }));
      expect(draw({ ...def, colors: null })).toBe(draw(def));
    }
  });

  it("keeps colours to version 5", () => {
    expect(() => draw({ ...bars, v: 4, colors: [2] })).toThrow(
      /"colors" needs "v": 5/
    );
    expect(() =>
      draw({ ...one, v: 4, rows: [{ label: "x", values: [1], color: 1 }] })
    ).toThrow(/a row's "color" needs "v": 5/);
  });

  it("draws a series, and its key, in its picked colour", () => {
    for (const chart of ["grouped-bar", "stacked-bar", "line"] as const) {
      const body = draw({ ...bars, chart, colors: [2, "muted"] });
      expect(body).toContain(aqua);
      expect(body).toContain(grey);
      expect(body).not.toContain(red);
      expect(body).not.toContain(blue);
    }
    const sideways = draw({ ...bars, horizontal: true, colors: [null, 2] });
    expect(sideways).toContain(red);
    expect(sideways).toContain(aqua);
    expect(sideways).not.toContain(blue);
  });

  it("changes only the colour: every stroke stays where it was", () => {
    const paths = (body: string) => body.match(/ d="[^"]*"/g);
    expect(paths(draw({ ...bars, colors: ["muted", 7] }))).toEqual(
      paths(draw(bars))
    );
  });

  it("picks out one bar of a single series", () => {
    const rows = [
      { label: "x", values: [3], color: "muted" },
      { label: "y", values: [6], color: 1 },
    ];
    for (const extra of [{}, { horizontal: true }, { cumulative: true }]) {
      const body = draw({ ...one, ...extra, rows });
      expect(body).toContain(grey);
      expect(body).toContain(blue);
    }
  });

  it("colours a donut's, waffle's and timeline's rows, and their key", () => {
    for (const chart of ["donut", "waffle", "timeline"] as const) {
      const body = draw({
        ...one,
        chart,
        rows: [
          { label: "x", values: [3], color: 2 },
          { label: "y", values: [6], color: "muted" },
        ],
      });
      expect(body).toContain(aqua);
      expect(body).toContain(grey);
      expect(body).not.toContain(red);
    }
  });

  it("leaves the colours to the page under classes", () => {
    const { body } = renderChart(
      { ...bars, colors: ["muted", 2] },
      { palette: "classes" }
    );
    expect(body).toContain('class="sk-muted"');
    expect(body).toContain('class="sk-c2"');
    expect(body).not.toContain("#");
  });

  it.each([
    [{ ...bars, colors: "red" }, /must be a list/],
    [{ ...bars, colors: ["#f00"] }, /colors\[0\] must be a whole number/],
    [{ ...bars, colors: [8] }, /from 0 to 7/],
    [{ ...bars, colors: [1.5] }, /whole number/],
    [{ ...bars, colors: [1, 2, 3] }, /more than one per series/],
    [{ ...bars, chart: "donut", colors: [1] }, /doesn't apply to a donut/],
    [
      { ...bars, rows: [{ label: "x", values: [1, 2], color: 1 }] },
      /bars of one series/,
    ],
    [
      { ...one, chart: "line", rows: [{ label: "x", values: [1], color: 1 }] },
      /bars of one series/,
    ],
  ])("refuses a colour it can't use (%#)", (def, message) => {
    expect(() => draw(def)).toThrow(message);
  });

  it("keeps the grey readable: at least 3:1 on white", () => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(grey.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    expect(1.05 / (luminance + 0.05)).toBeGreaterThanOrEqual(3);
  });
});
