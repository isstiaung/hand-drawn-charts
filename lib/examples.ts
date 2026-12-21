import { defaultSnapshot } from "./store";
import type { ChartSnapshot } from "./types";

const example = (chart: Partial<ChartSnapshot>): ChartSnapshot => ({
  ...defaultSnapshot,
  xLabel: "",
  yLabel: "",
  seriesColors: (chart.seriesNames ?? defaultSnapshot.seriesNames).map(
    () => null
  ),
  ...chart,
});

/**
 * Charts to start from, listed in My Charts by their titles: between them
 * they show what the editor can do (notes, targets, units, highlights,
 * parts of a whole, timelines).
 */
export const EXAMPLES: ChartSnapshot[] = [
  example({
    title: "A side project, honestly",
    yLabel: "Hours",
    seriesNames: ["Planned", "Actual"],
    rows: [
      { label: "Idea", values: [3, 1] },
      { label: "Tooling", values: [2, 8] },
      { label: "Features", values: [10, 9] },
      { label: "Bugs", values: [2, 14] },
      { label: "README", values: [1, 0.5] },
    ],
    notes: [{ row: 3, series: 1, text: "every time" }],
    seed: 11,
  }),
  example({
    title: "Books read, against the plan",
    chartType: "line",
    seriesNames: ["Read"],
    rows: [3, 1, 2, 0, 1, 4, 5, 2, 1, 1, 2, 4].map((n, i) => ({
      label: "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ")[i],
      values: [n],
    })),
    cumulative: true,
    target: { value: 24, label: "Two a month", as: "pace" },
    unit: "books",
    seriesColors: [1],
    seed: 3,
  }),
  example({
    title: "What's in the Downloads folder",
    horizontal: true,
    seriesNames: ["Share"],
    rows: [
      { label: "Installers I ran once", values: [41], color: 0 },
      { label: "PDFs named “final”", values: [23], color: "muted" },
      { label: "Screenshots", values: [19], color: "muted" },
      { label: "The same photo, twice", values: [11], color: "muted" },
      { label: "What I was looking for", values: [6], color: "muted" },
    ],
    unit: "%",
    seed: 7,
  }),
  example({
    title: "A weekday",
    chartType: "donut",
    seriesNames: ["Hours"],
    rows: [
      { label: "Sleep", values: [7.5] },
      { label: "Work", values: [9] },
      { label: "Commute", values: [1.5] },
      { label: "Everything else", values: [6] },
    ],
    seed: 4,
  }),
  example({
    title: "A year of books",
    chartType: "waffle",
    seriesNames: ["Books"],
    rows: [
      { label: "Paper", values: [22] },
      { label: "Kindle", values: [14] },
      { label: "Audio", values: [10] },
    ],
    seed: 8,
  }),
  example({
    title: "A side project's life",
    chartType: "timeline",
    yLabel: "Weeks",
    seriesNames: ["From", "To"],
    rows: [
      { label: "Idea", values: [0, 2] },
      { label: "Tooling", values: [1, 6] },
      { label: "Features", values: [5, 15] },
      { label: "Bugs", values: [9, 21] },
      { label: "Launch", values: [21, 22] },
    ],
    seed: 6,
  }),
];
