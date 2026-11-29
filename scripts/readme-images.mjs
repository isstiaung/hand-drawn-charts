// Draws the README's example charts with the renderer bundle itself
// (lib-dist/render-chart.mjs), the way another site would use it, into
// docs/images/. Each SVG embeds the chart font so GitHub shows it as drawn.
//
//   npm run readme-images
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { CHART_DEF_VERSION, renderChart } from "../lib-dist/render-chart.mjs";

const OUT = "docs/images";
const FONT = readFileSync("public/fonts/shantell-sans.woff2").toString("base64");
// The editor's default font and its measure (lib/fonts.ts)
const APP = { palette: "app", fontFamily: "Shantell Sans, cursive", charWidth: 0.58 };

function svgFile(name, label, width, height, charts) {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${label}">` +
    `<style>@font-face{font-family:"Shantell Sans";src:url(data:font/woff2;base64,${FONT}) format("woff2")}</style>` +
    `<rect width="100%" height="100%" fill="white"/>` +
    charts
      .map(({ x, y, body }) => `<g transform="translate(${x} ${y})">${body}</g>`)
      .join("") +
    `</svg>\n`;
  writeFileSync(`${OUT}/${name}.svg`, svg);
  console.log(`${OUT}/${name}.svg`);
}

// Drawn as the editor draws them today: the newest definition version
const draw = (def, opts) =>
  renderChart({ v: CHART_DEF_VERSION, ...def }, { ...APP, ...opts });

function single(name, label, def, opts) {
  const { width, height, body } = draw(def, opts);
  svgFile(name, label, width, height, [{ x: 0, y: 0, body }]);
}

mkdirSync(OUT, { recursive: true });

single(
  "grouped-bar",
  "Grouped bar chart: a side project, hours planned against hours spent",
  {
    chart: "grouped-bar",
    title: "A side project, honestly",
    xLabel: "",
    yLabel: "Hours",
    series: ["Planned", "Actual"],
    rows: [
      { label: "Idea", values: [3, 1] },
      { label: "Tooling", values: [2, 8] },
      { label: "Features", values: [10, 9] },
      { label: "Bugs", values: [2, 14] },
      { label: "README", values: [1, 0.5] },
    ],
    seed: 11,
  },
  { width: 480, height: 320 }
);

single(
  "stacked-bar",
  "Stacked bar chart: where a work week's hours went, by day",
  {
    chart: "stacked-bar",
    title: "Where the week went",
    xLabel: "",
    yLabel: "Hours",
    series: ["Meetings", "Deep work", "Slack"],
    rows: [
      { label: "Mon", values: [4, 2, 2] },
      { label: "Tue", values: [2, 5, 1] },
      { label: "Wed", values: [5, 1, 2] },
      { label: "Thu", values: [1, 6, 1] },
      { label: "Fri", values: [3, 2, 3] },
    ],
    fill: "cross-hatch",
    seed: 5,
  },
  { width: 480, height: 320 }
);

single(
  "line",
  "Line chart: mood through a deploy, dipping when the build fails",
  {
    chart: "line",
    title: "Mood during a deploy",
    xLabel: "",
    yLabel: "Mood",
    series: ["Mood"],
    rows: ["push", "build", "fail", "fix", "merge", "live"].map((label, i) => ({
      label,
      values: [[6, 5, 1, 4, 7, 9][i]],
    })),
    seed: 3,
  },
  { width: 480, height: 320 }
);

single(
  "donut",
  "Donut chart: where a weekday's 24 hours go",
  {
    chart: "donut",
    title: "A weekday",
    series: ["Hours"],
    rows: [
      { label: "Sleep", values: [7.5] },
      { label: "Work", values: [9] },
      { label: "Commute", values: [1.5] },
      { label: "Everything else", values: [6] },
    ],
    seed: 4,
  },
  { width: 480, height: 320 }
);

single(
  "waffle",
  "Waffle chart: a year of books by format, a hundred squares shared out",
  {
    chart: "waffle",
    title: "A year of books",
    series: ["Books"],
    rows: [
      { label: "Paper", values: [22] },
      { label: "Kindle", values: [14] },
      { label: "Audio", values: [10] },
    ],
    seed: 8,
  },
  { width: 480, height: 320 }
);

single(
  "timeline",
  "Timeline: a side project's stages over 22 weeks, overlapping stages on rows of their own",
  {
    chart: "timeline",
    title: "A side project's life",
    xLabel: "",
    yLabel: "Weeks",
    series: ["From", "To"],
    rows: [
      { label: "Idea", values: [0, 2] },
      { label: "Tooling", values: [1, 6] },
      { label: "Features", values: [5, 15] },
      { label: "Bugs", values: [9, 21] },
      { label: "Launch", values: [21, 22] },
    ],
    seed: 6,
  },
  { width: 480, height: 320 }
);

// One small chart per fill style, four to a row
const fills = [
  "hachure",
  "solid",
  "zigzag",
  "cross-hatch",
  "dots",
  "dashed",
  "zigzag-line",
];
const W = 220,
  H = 170;
svgFile(
  "fills",
  "The seven fill styles: hachure, solid, zigzag, cross-hatch, dots, dashed, zigzag-line",
  W * 4,
  H * 2,
  fills.map((fill, i) => ({
    x: (i % 4) * W,
    y: Math.floor(i / 4) * H,
    body: draw(
      {
        chart: "grouped-bar",
        title: fill,
        series: ["A", "B"],
        rows: [
          { label: "x", values: [3, 5] },
          { label: "y", values: [6, 4] },
        ],
        fill,
        seed: 7,
      },
      {
        width: W,
        height: H,
        legend: false,
        fontSize: { tick: 10, category: 11, title: 14 },
      }
    ).body,
  }))
);
