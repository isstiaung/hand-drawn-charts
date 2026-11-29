"use client";

import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { tooltipHidden, tooltipTransition } from "@/lib/machines/tooltip";
import { useChartStore } from "@/lib/store";
import { useChartDimensions } from "./charts/shared/useChartDimensions";
import { fontStack } from "@/lib/fonts";
import { chartExtras, isHorizontal } from "@/lib/snapshot";
import type { ChartFont } from "@/lib/types";
import RoughChart from "./charts/RoughChart";
import { describeValue } from "./charts/shared/rowTargets";

/**
 * True once the chart's font is loaded (or failed to), so text measures
 * right; false again while a newly picked font loads.
 */
function useChartFontLoaded(font: ChartFont) {
  const [loaded, setLoaded] = useState<ChartFont | null>(null);

  useEffect(() => {
    let active = true;
    const done = () => {
      if (active) setLoaded(font);
    };
    document.fonts.load(`14px ${fontStack(font)}`).then(done, done);
    return () => {
      active = false;
    };
  }, [font]);

  return loaded === font;
}

export default function ChartCanvas() {
  const containerRef = useRef<HTMLDivElement>(null);
  const { width, height } = useChartDimensions(containerRef);
  const font = useChartStore((s) => s.font);
  const fontLoaded = useChartFontLoaded(font);
  const [tooltipState, onTooltip] = useReducer(
    tooltipTransition,
    tooltipHidden
  );
  const tooltip = tooltipState.status === "shown" ? tooltipState.tip : null;
  const shown = tooltipState.status === "shown";

  const chartType = useChartStore((s) => s.chartType);
  const horizontal = useChartStore(isHorizontal);
  const cumulative = useChartStore((s) => s.cumulative);
  const target = useChartStore((s) => s.target);
  const logScale = useChartStore((s) => s.logScale);
  const notes = useChartStore((s) => s.notes);
  const rows = useChartStore((s) => s.rows);
  const seriesNames = useChartStore((s) => s.seriesNames);
  const title = useChartStore((s) => s.title);
  const xLabel = useChartStore((s) => s.xLabel);
  const yLabel = useChartStore((s) => s.yLabel);
  const roughness = useChartStore((s) => s.roughness);
  const fillStyle = useChartStore((s) => s.fillStyle);
  const seed = useChartStore((s) => s.seed);
  // Running total, target and log scale, where they apply (lib/snapshot.ts)
  const extras = useMemo(
    () =>
      chartExtras({
        cumulative,
        target,
        logScale,
        notes,
        chartType,
        horizontal,
        rows,
      }),
    [cumulative, target, logScale, notes, chartType, horizontal, rows]
  );

  // Tapping elsewhere or pressing Escape dismisses the tooltip
  useEffect(() => {
    if (!shown) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!(e.target instanceof Element && e.target.closest(".row-target"))) {
        onTooltip({ type: "DISMISS" });
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onTooltip({ type: "DISMISS" });
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [shown]);

  // Flip the tooltip to the other side of the pointer near the right/bottom
  const flipX = tooltip ? tooltip.x > width / 2 : false;
  const flipY = tooltip ? tooltip.y > height / 2 : false;

  return (
    <div
      ref={containerRef}
      id="chart-container"
      data-machine="tooltip"
      data-state={tooltipState.status}
      data-via={shown ? tooltipState.via : undefined}
      className="w-full bg-white rounded-lg relative overflow-hidden"
      style={{ minHeight: 300 }}
    >
      {width > 0 && (
        <RoughChart
          chartType={chartType}
          horizontal={horizontal}
          extras={extras}
          width={width}
          height={height}
          rows={rows}
          seriesNames={seriesNames}
          title={title}
          xLabel={xLabel}
          yLabel={yLabel}
          roughness={roughness}
          fillStyle={fillStyle}
          font={font}
          seed={seed}
          fontLoaded={fontLoaded}
          onTooltip={onTooltip}
        />
      )}

      {tooltip && (
        <div
          role="tooltip"
          className="absolute pointer-events-none bg-white border-2 border-black rounded-lg px-3 py-2 shadow-lg z-10 max-w-[min(16rem,calc(50%_-_12px))]"
          style={{
            left: tooltip.x + (flipX ? -12 : 12),
            top: tooltip.y + (flipY ? -12 : 12),
            transform: `translate(${flipX ? "-100%" : "0"}, ${flipY ? "-100%" : "0"})`,
            fontFamily: fontStack(font),
          }}
        >
          <div className="font-bold text-sm mb-1 break-words">
            {tooltip.label}
          </div>
          {tooltip.items.map((item, i) => (
            <div key={i} className="flex items-center gap-2 text-xs">
              <span
                className="w-3 h-3 rounded-sm inline-block shrink-0"
                style={{ backgroundColor: item.color }}
              />
              <span className="break-words">
                {item.name}: {describeValue(item)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
