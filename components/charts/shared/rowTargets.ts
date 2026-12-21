import type { Slot } from "@/lib/chart";
import { formatValue } from "@/lib/chart/format";
import { runningTotals } from "@/lib/chart/scales";
import { appColor, markInk, pickedInk } from "@/lib/chart/paint";
import { rowsFor, seriesColored } from "@/lib/snapshot";
import type { TooltipEvent } from "@/lib/machines/tooltip";
import { isPartChart, type ChartSnapshot, type TooltipData } from "@/lib/types";
import { EXPORT_EXCLUDE_ATTR } from "./config";
import { svgNode } from "./svg";

interface RowTargetOptions {
  svg: SVGSVGElement;
  /** One column per row, from the renderer */
  slots: Slot[];
  chart: ChartSnapshot;
  /** Raw pointer/focus events; lib/machines/tooltip.ts decides what they do */
  onTooltip: (event: TooltipEvent) => void;
}

/** A value as a tooltip or screen reader gives it: "6 (24 so far)", "no value" */
export function describeValue(item: {
  value: number | null;
  total?: number | null;
  share?: number;
}): string {
  if (item.value === null) return "no value";
  const total =
    item.total !== undefined && item.total !== null
      ? ` (${formatValue(item.total)} so far)`
      : "";
  const share =
    item.share !== undefined
      ? ` (${formatValue(Math.round(item.share * 1000) / 10)}%)`
      : "";
  return `${formatValue(item.value)}${total}${share}`;
}

/**
 * Adds one invisible, focusable column per row spanning the plot height.
 * Hovering, tapping, or tabbing to it shows the row's tooltip, so even
 * zero-height bars are reachable, and screen readers read the row's values.
 */
export function addRowTargets({
  svg,
  slots,
  chart,
  onTooltip,
}: RowTargetOptions) {
  const { seriesNames } = chart;
  const rows = rowsFor(chart);
  // A whole's parts: tooltips give each part's share of its whole
  const parts = isPartChart(chart.chartType);
  // The chart draws running totals, so tooltips give the total so far too
  const cumulative = seriesColored(chart) && chart.cumulative;
  const drawn = { rows, colors: chart.seriesColors };
  const layer = svgNode("g", { [EXPORT_EXCLUDE_ATTR]: "" });
  const totals = cumulative ? runningTotals(rows) : null;
  // Each series is a whole: its parts' sum
  const wholes = seriesNames.map((_, s) =>
    rows.reduce((sum, row) => sum + Math.max(0, row.values[s] ?? 0), 0)
  );
  slots.forEach((slot, i) => {
    // A part with nothing to draw has no outline to hover
    if (slot.d === "") return;
    const row = rows[i];
    const items = row.values.map((value, s) => ({
      // A part's colour is its row's; a series' its own
      color: appColor(parts ? pickedInk(row.color, i) : markInk(drawn, i, s)),
      name: seriesNames[s] ?? `Series ${s + 1}`,
      value,
      ...(totals ? { total: totals[i].values[s] } : {}),
      ...(parts && value !== null && wholes[s] > 0
        ? { share: value / wholes[s] }
        : {}),
    }));
    const height = slot.bottom - slot.top;
    // A slice or a waffle's cells hover by their own outline
    const target: SVGGeometryElement = svgNode(slot.d ? "path" : "rect", {
      ...(slot.d
        ? { d: slot.d }
        : { x: slot.x, y: slot.top, width: slot.width, height }),
      fill: "transparent",
      class: "row-target",
      tabindex: 0,
      role: "img",
      "aria-label": `${row.label || `Row ${i + 1}`}: ${items
        .map((item) => `${item.name} ${describeValue(item)}`)
        .join(", ")}`,
    });

    const tip = (x: number, y: number): TooltipData => ({
      x,
      y,
      label: row.label,
      items,
    });
    const pointer = (e: PointerEvent) => {
      const box = svg.getBoundingClientRect();
      onTooltip({
        type: "POINTER",
        pointerType: e.pointerType,
        tip: tip(e.clientX - box.left, e.clientY - box.top),
      });
    };

    target.addEventListener("pointerenter", pointer);
    target.addEventListener("pointermove", pointer);
    target.addEventListener("pointerleave", (e) =>
      onTooltip({ type: "LEAVE", pointerType: e.pointerType })
    );
    target.addEventListener("focus", () => {
      // Clicks focus too; only keyboard focus anchors the tooltip to the row
      if (target.matches(":focus-visible")) {
        onTooltip({
          type: "FOCUS",
          tip: tip(slot.x + slot.width / 2, slot.top + height / 3),
        });
      }
    });
    target.addEventListener("blur", () => onTooltip({ type: "BLUR" }));

    layer.appendChild(target);
  });

  svg.appendChild(layer);
}
