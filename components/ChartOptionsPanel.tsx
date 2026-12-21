"use client";

import { useEffect, useId, useState } from "react";
import { useChartStore } from "@/lib/store";
import { CHART_FONT_INFO } from "@/lib/fonts";
import { isPartChart } from "@/lib/types";
import ChartExtrasControls from "./ChartExtrasControls";
import ColorPicker from "./ColorPicker";
import { CHART_FONTS, type ChartFont, type FillStyle } from "@/lib/types";

const fillStyles: { value: FillStyle; label: string }[] = [
  { value: "hachure", label: "Hachure" },
  { value: "solid", label: "Solid" },
  { value: "zigzag", label: "Zigzag" },
  { value: "cross-hatch", label: "Cross hatch" },
  { value: "dots", label: "Dots" },
  { value: "dashed", label: "Dashed" },
  { value: "zigzag-line", label: "Zigzag line" },
];

/** How the chart is drawn: roughness, fill, font, colours, a fresh sketch */
export default function ChartOptionsPanel() {
  const roughness = useChartStore((s) => s.roughness);
  const fillStyle = useChartStore((s) => s.fillStyle);
  const setRoughness = useChartStore((s) => s.setRoughness);
  const setFillStyle = useChartStore((s) => s.setFillStyle);
  const font = useChartStore((s) => s.font);
  const setFont = useChartStore((s) => s.setFont);
  const regenerateSeed = useChartStore((s) => s.regenerateSeed);
  const headingId = useId();
  const roughnessId = useId();
  const fillStyleId = useId();
  const fontId = useId();

  return (
    <section className="panel" aria-labelledby={headingId}>
      <div className="flex items-center justify-between">
        <h2 id={headingId} className="panel-title">
          Style
        </h2>
        <button
          type="button"
          onClick={regenerateSeed}
          className="btn btn-xs btn-ghost text-pencil"
          title="Redraw the sketch strokes with new randomness"
        >
          Re-roll sketch
        </button>
      </div>

      <div>
        <label
          htmlFor={roughnessId}
          className="field-label flex justify-between"
        >
          <span>Roughness</span>
          <span className="tabular-nums text-base-content">
            {roughness.toFixed(1)}
          </span>
        </label>
        <input
          id={roughnessId}
          type="range"
          min="0"
          max="4"
          step="0.1"
          value={roughness}
          onChange={(e) => setRoughness(parseFloat(e.target.value))}
          className="range w-full"
        />
      </div>

      <div className="grid grid-cols-[1fr_1.25fr] gap-2">
        <div className="min-w-0">
          <label htmlFor={fillStyleId} className="field-label">
            Fill
          </label>
          <select
            id={fillStyleId}
            value={fillStyle}
            onChange={(e) => setFillStyle(e.target.value as FillStyle)}
            className="select select-sm w-full"
          >
            {fillStyles.map((fs) => (
              <option key={fs.value} value={fs.value}>
                {fs.label}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-0">
          <label htmlFor={fontId} className="field-label">
            Font
          </label>
          <select
            id={fontId}
            value={font}
            onChange={(e) => setFont(e.target.value as ChartFont)}
            className="select select-sm w-full"
          >
            {CHART_FONTS.map((f) => (
              <option key={f} value={f}>
                {CHART_FONT_INFO[f].label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <ColorPicker />
    </section>
  );
}

/**
 * Running total, log scale, a target and the value axis: folded away until one is wanted,
 * and open whenever one is in use. A donut or waffle has none of them.
 */
export function ChartExtrasPanel() {
  const inUse = useChartStore(
    (s) =>
      s.cumulative ||
      s.logScale ||
      s.target !== null ||
      s.unit !== "" ||
      s.min !== null ||
      s.max !== null
  );
  const chartType = useChartStore((s) => s.chartType);
  const resetToDefaults = useChartStore((s) => s.resetToDefaults);
  // Opens when an option comes into use (a chart opened from My Charts, an
  // undo), but only the person closes it, never mid-edit
  const [open, setOpen] = useState(inUse);
  useEffect(() => {
    if (inUse) setOpen(true);
  }, [inUse]);
  const which =
    chartType === "timeline"
      ? "Target, unit, axis"
      : "Totals, target, unit, axis";

  return (
    <>
      {!isPartChart(chartType) && (
        <details
          open={open}
          onToggle={(e) => setOpen(e.currentTarget.open)}
          className="panel group"
        >
          <summary className="panel-title flex cursor-pointer list-none items-center justify-between rounded-sm [&::-webkit-details-marker]:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            <span>Options</span>
            <span className="hint ml-auto mr-2 group-open:hidden">{which}</span>
            <svg
              viewBox="0 0 12 12"
              width="12"
              height="12"
              aria-hidden="true"
              className="shrink-0 text-pencil transition-transform group-open:rotate-180"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            >
              <path d="M2.5 4.5l3.5 3.2 3.6-3.3" />
            </svg>
          </summary>
          <ChartExtrasControls />
        </details>
      )}
      <div className="pt-1">
        <button
          type="button"
          onClick={() => {
            if (
              window.confirm(
                "Replace your chart with the sample data? You can undo this."
              )
            ) {
              resetToDefaults();
            }
          }}
          className="inline-flex min-h-6 items-center self-start cursor-pointer text-xs text-pencil underline decoration-dotted underline-offset-4 hover:text-error"
        >
          Reset to sample data
        </button>
      </div>
    </>
  );
}
