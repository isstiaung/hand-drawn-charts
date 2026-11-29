import { describe, it, expect } from "vitest";
import {
  blogFigureFence,
  blogFigureJson,
  blogFigureName,
  toBlogFigure,
} from "./blogFigure";
import { renderChart } from "./chart";
import { defaultSnapshot } from "./store";

describe("blog figures", () => {
  it("map the chart onto the sketch figure's fields", () => {
    expect(toBlogFigure({ ...defaultSnapshot, chartType: "line" })).toEqual({
      v: 2,
      type: "sketch",
      chart: "line",
      title: "Title",
      xLabel: "X Axis Label",
      yLabel: "Y Axis Label",
      series: ["Plan", "Reality"],
      rows: defaultSnapshot.rows,
      roughness: 1.5,
      fill: "hachure",
      seed: 42,
    });
  });

  it("say horizontal only for bars that lie on their side", () => {
    expect(toBlogFigure(defaultSnapshot)).not.toHaveProperty("horizontal");
    expect(
      toBlogFigure({ ...defaultSnapshot, horizontal: true }).horizontal
    ).toBe(true);
    // A line chart can't, whatever the toggle remembers
    expect(
      toBlogFigure({ ...defaultSnapshot, horizontal: true, chartType: "line" })
    ).not.toHaveProperty("horizontal");
  });

  it("carry tracks for a timeline, and only for a timeline", () => {
    const rows = [{ label: "a", values: [1, 2], track: "Work" }];
    expect(
      toBlogFigure({ ...defaultSnapshot, chartType: "timeline", rows }).rows[0]
    ).toEqual({ label: "a", values: [1, 2], track: "Work" });
    expect(toBlogFigure({ ...defaultSnapshot, rows }).rows[0]).toEqual({
      label: "a",
      values: [1, 2],
    });
  });

  it("always render, whatever the editor holds", () => {
    // A negative part, and more notes than the renderer takes
    const figures = [
      toBlogFigure({
        ...defaultSnapshot,
        chartType: "donut",
        rows: [
          { label: "a", values: [-10, 20] },
          { label: "b", values: [20, 30] },
        ],
      }),
      toBlogFigure({
        ...defaultSnapshot,
        notes: Array.from({ length: 60 }, () => ({
          row: 0,
          series: 0,
          text: "n",
        })),
      }),
    ];
    for (const figure of figures) {
      expect(() => renderChart(figure, { palette: "classes" })).not.toThrow();
    }
  });

  it("are pretty-printed JSON ending in a newline, like a data file", () => {
    const json = blogFigureJson(defaultSnapshot);
    expect(JSON.parse(json).type).toBe("sketch");
    expect(json).toMatch(/^\{\n {2}"v": 2,\n {2}"type": "sketch",[\s\S]*\}\n$/);
  });

  it("are named after the title in the blog's figure-name alphabet", () => {
    const name = blogFigureName({
      ...defaultSnapshot,
      title: "  Q3 Revenue — North & South (draft) ",
    });
    expect(name).toBe("q3-revenue-north-south-draft");
    expect(name).toMatch(/^[a-z0-9-]+$/);
    expect(blogFigureName({ ...defaultSnapshot, title: "📈" })).toBe("chart");
  });

  it("never end a long name on a dash", () => {
    const name = blogFigureName({
      ...defaultSnapshot,
      title: `${"a".repeat(59)} b`,
    });
    expect(name.endsWith("-")).toBe(false);
  });

  it("come with the fence a post uses", () => {
    expect(blogFigureFence("q3-revenue")).toBe("```fig\nq3-revenue\n```");
  });
});
