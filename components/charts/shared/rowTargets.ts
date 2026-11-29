import type { Slot } from "@/lib/chart";
import { formatValue } from "@/lib/chart/format";
import { APP_SERIES_COLORS } from "@/lib/chart/paint";
import type { TooltipEvent } from "@/lib/machines/tooltip";
import type { DataRow, TooltipData } from "@/lib/types";
import { EXPORT_EXCLUDE_ATTR } from "./config";
import { svgNode } from "./svg";

interface RowTargetOptions {
  svg: SVGSVGElement;
  /** One column per row, from the renderer */
  slots: Slot[];
  rows: DataRow[];
  seriesNames: string[];
  /** Raw pointer/focus events; lib/machines/tooltip.ts decides what they do */
  onTooltip: (event: TooltipEvent) => void;
}

/**
 * Adds one invisible, focusable column per row spanning the plot height.
 * Hovering, tapping, or tabbing to it shows the row's tooltip, so even
 * zero-height bars are reachable, and screen readers read the row's values.
 */
export function addRowTargets({
  svg,
  slots,
  rows,
  seriesNames,
  onTooltip,
}: RowTargetOptions) {
  const layer = svgNode("g", { [EXPORT_EXCLUDE_ATTR]: "" });
  slots.forEach((slot, i) => {
    const row = rows[i];
    const items = row.values.map((value, s) => ({
      color: APP_SERIES_COLORS[s % APP_SERIES_COLORS.length],
      name: seriesNames[s] ?? `Series ${s + 1}`,
      value,
    }));
    const height = slot.bottom - slot.top;
    const target = svgNode("rect", {
      x: slot.x,
      y: slot.top,
      width: slot.width,
      height,
      fill: "transparent",
      class: "row-target",
      tabindex: 0,
      role: "img",
      "aria-label": `${row.label || `Row ${i + 1}`}: ${items
        .map((item) => `${item.name} ${formatValue(item.value)}`)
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
