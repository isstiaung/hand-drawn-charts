"use client";

import { useId, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import {
  APP_SERIES_COLORS,
  appColor,
  markInk,
  pickedInk,
} from "@/lib/chart/paint";
import { pickSnapshot, rowsColored, seriesColored } from "@/lib/snapshot";
import { useChartStore } from "@/lib/store";
import {
  isPartChart,
  type ChartColor,
  type ChartSnapshot,
  type ColorTarget,
} from "@/lib/types";

/** APP_SERIES_COLORS' names, in its order (lib/chart/paint.ts) */
const NAMES = [
  "Red",
  "Blue",
  "Aqua",
  "Orange",
  "Violet",
  "Mustard",
  "Pink",
  "Green",
];

interface Item extends ColorTarget {
  name: string;
  /** What's picked, or null for the usual colour */
  picked: ChartColor | null;
  /** What it's drawn in */
  shown: string;
}

/** A row's usual colour: a timeline's go by place in their lane */
function usualColor(chart: ChartSnapshot, row: number): number {
  if (isPartChart(chart.chartType)) return row;
  const lane = chart.rows[row].track ?? "";
  // Only rows with a span to draw take a place
  const spans = (r: ChartSnapshot["rows"][number]) =>
    r.values.slice(0, 2).every((v) => v !== null);
  return chart.rows
    .slice(0, row)
    .filter((r) => (r.track ?? "") === lane && spans(r)).length;
}

/** What this chart can colour: its series, its rows, or both */
function itemsOf(chart: ChartSnapshot): Item[] {
  const items: Item[] = [];
  const colors = chart.seriesColors;
  if (seriesColored(chart)) {
    chart.seriesNames.forEach((name, index) =>
      items.push({
        kind: "series",
        index,
        name: name || `Series ${index + 1}`,
        picked: colors[index] ?? null,
        shown: appColor(pickedInk(colors[index], index)),
      })
    );
  }
  if (rowsColored(chart)) {
    chart.rows.forEach((row, index) =>
      items.push({
        kind: "row",
        index,
        name: row.label || `Row ${index + 1}`,
        picked: row.color ?? null,
        shown: appColor(
          seriesColored(chart)
            ? markInk({ rows: chart.rows, colors }, index, 0)
            : pickedInk(row.color, usualColor(chart, index))
        ),
      })
    );
  }
  return items;
}

/**
 * Picks a colour for a series, or for a row where rows have their own, from
 * the palette the chart is drawn with; or greys the rest so one stands out.
 */
export default function ColorPicker() {
  const chart = useChartStore(useShallow(pickSnapshot));
  const setColor = useChartStore((s) => s.setColor);
  const highlight = useChartStore((s) => s.highlight);
  const resetColors = useChartStore((s) => s.resetColors);
  const [chosen, setChosen] = useState(0);
  const labelId = useId();

  const items = itemsOf(chart);
  // The chart may have changed under the choice
  const item = items[Math.min(chosen, items.length - 1)];
  if (!item) return null;
  const alike = items.filter((other) => other.kind === item.kind).length;

  const swatch = (color: ChartColor | null, name: string, css?: string) => (
    <button
      key={name}
      type="button"
      onClick={() => setColor(item, color)}
      aria-label={name}
      aria-pressed={item.picked === color}
      title={name}
      className="swatch"
      style={css ? { backgroundColor: css } : undefined}
    >
      {!css && "Auto"}
    </button>
  );

  return (
    <div role="group" aria-labelledby={labelId} className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span id={labelId} className="text-xs text-pencil">
          Colours
        </span>
        {items.some((i) => i.picked !== null) && (
          <button
            type="button"
            onClick={resetColors}
            className="btn btn-xs btn-ghost text-pencil"
          >
            Reset colours
          </button>
        )}
      </div>
      <div className="-m-0.5 flex max-h-32 flex-wrap gap-1 overflow-y-auto p-0.5">
        {items.map((i, at) => (
          <button
            key={`${i.kind}-${i.index}`}
            type="button"
            onClick={() => setChosen(at)}
            aria-pressed={i === item}
            className={`btn btn-xs max-w-full ${i === item ? "border-primary text-primary" : ""}`}
          >
            <span
              aria-hidden="true"
              className="size-2.5 shrink-0 rounded-xs"
              style={{ backgroundColor: i.shown }}
            />
            <span className="truncate">{i.name}</span>
          </button>
        ))}
      </div>
      <div
        role="group"
        aria-label={`Colour for ${item.name}`}
        className="grid grid-cols-5 gap-1"
      >
        {swatch(null, "Usual colour")}
        {APP_SERIES_COLORS.map((css, i) => swatch(i, NAMES[i], css))}
        {swatch("muted", "Grey", appColor("muted"))}
      </div>
      {alike > 1 && (
        <button
          type="button"
          onClick={() => highlight(item)}
          className="btn btn-xs self-start max-w-full"
          title="Grey the others, so this one stands out"
        >
          <span className="truncate">Highlight {item.name}</span>
        </button>
      )}
    </div>
  );
}
