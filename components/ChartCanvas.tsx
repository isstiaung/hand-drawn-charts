"use client";

import { useEffect, useReducer, useRef, useState } from "react";
import { tooltipHidden, tooltipTransition } from "@/lib/machines/tooltip";
import { useChartStore } from "@/lib/store";
import { useChartDimensions } from "./charts/shared/useChartDimensions";
import { FONT_FAMILY, FONT_NAME } from "./charts/shared/config";
import { formatValue } from "@/lib/chart/format";
import RoughChart from "./charts/RoughChart";

/** True once the chart font is loaded (or failed to), so text measures right. */
function useChartFontLoaded() {
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    const done = () => {
      if (active) setLoaded(true);
    };
    document.fonts.load(`14px ${FONT_NAME}`).then(done, done);
    return () => {
      active = false;
    };
  }, []);

  return loaded;
}

export default function ChartCanvas() {
  const containerRef = useRef<HTMLDivElement>(null);
  const { width, height } = useChartDimensions(containerRef);
  const fontLoaded = useChartFontLoaded();
  const [tooltipState, onTooltip] = useReducer(
    tooltipTransition,
    tooltipHidden
  );
  const tooltip = tooltipState.status === "shown" ? tooltipState.tip : null;
  const shown = tooltipState.status === "shown";

  const chartType = useChartStore((s) => s.chartType);
  const rows = useChartStore((s) => s.rows);
  const seriesNames = useChartStore((s) => s.seriesNames);
  const title = useChartStore((s) => s.title);
  const xLabel = useChartStore((s) => s.xLabel);
  const yLabel = useChartStore((s) => s.yLabel);
  const roughness = useChartStore((s) => s.roughness);
  const fillStyle = useChartStore((s) => s.fillStyle);
  const seed = useChartStore((s) => s.seed);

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
          width={width}
          height={height}
          rows={rows}
          seriesNames={seriesNames}
          title={title}
          xLabel={xLabel}
          yLabel={yLabel}
          roughness={roughness}
          fillStyle={fillStyle}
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
            fontFamily: FONT_FAMILY,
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
                {item.name}: {formatValue(item.value)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
