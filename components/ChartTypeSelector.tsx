"use client";

import { useId } from "react";
import { isHorizontal } from "@/lib/snapshot";
import { useChartStore } from "@/lib/store";
import type { ChartType } from "@/lib/types";

/**
 * Each type's icon, drawn a little off true like the charts themselves:
 * a 28 × 20 sketch in the current colour.
 */
const icons: Record<ChartType, React.ReactNode> = {
  "grouped-bar": (
    <>
      <path d="M3 18.5V10.2h3.6v8.3M7.1 18.5V6.4h3.5v12.1" />
      <path d="M15 18.5v-6.1h3.5v6.1M18.9 18.5V3.6h3.6v14.9" />
      <path d="M1.5 18.7l25.2-.3" />
    </>
  ),
  "stacked-bar": (
    <>
      <path d="M4.5 18.5V8.1h5.2v10.4M4.6 12.9h5" />
      <path d="M16.8 18.5V3.2h5.3v15.3M16.9 11.6l5.1-.2" />
      <path d="M1.5 18.7l25.2-.3" />
    </>
  ),
  line: (
    <>
      <path d="M2.5 16.2l6.2-5.1 6.4 2.6 8.9-9.6" />
      <circle cx="8.7" cy="11.1" r="1.6" />
      <circle cx="15.1" cy="13.7" r="1.6" />
      <circle cx="24" cy="4.1" r="1.6" />
    </>
  ),
  donut: (
    <>
      <path d="M14 2.4a7.7 7.6 0 1 1-7.3 5.3" />
      <path d="M14 6.6a3.4 3.4 0 1 1-3.3 2.6" />
      <path d="M14.1 2.5l-.1 4.1M6.8 7.8l3.9 1.4" />
    </>
  ),
  waffle: (
    <>
      <path d="M7.2 3.1h3.6v3.6H7.2zM12.2 3.2h3.6v3.5h-3.6zM17.2 3h3.6v3.7h-3.6z" />
      <path d="M7.1 8.2h3.7v3.6H7.1zM12.2 8.1h3.6v3.7h-3.6zM17.3 8.2h3.5v3.6h-3.5z" />
      <path d="M7.2 13.2h3.6v3.6H7.2zM12.1 13.3h3.7v3.5h-3.7z" />
    </>
  ),
  timeline: (
    <>
      <path d="M2.8 3.6h11.6v3.5H2.8zM9.3 8.5h14.1V12H9.3zM5.6 13.4h8.5v3.5H5.6z" />
      <path d="M1.5 18.9l25.1-.2" />
    </>
  ),
};

const chartTypes: { value: ChartType; label: string }[] = [
  { value: "grouped-bar", label: "Grouped bar" },
  { value: "stacked-bar", label: "Stacked bar" },
  { value: "line", label: "Line" },
  { value: "donut", label: "Donut" },
  { value: "waffle", label: "Waffle" },
  { value: "timeline", label: "Timeline" },
];

export default function ChartTypeSelector() {
  const chartType = useChartStore((s) => s.chartType);
  const setChartType = useChartStore((s) => s.setChartType);
  const horizontal = useChartStore(isHorizontal);
  const setHorizontal = useChartStore((s) => s.setHorizontal);
  const isBar = chartType === "grouped-bar" || chartType === "stacked-bar";
  const headingId = useId();

  return (
    <section className="panel" aria-labelledby={headingId}>
      <h2 id={headingId} className="panel-title">
        Chart
      </h2>
      <div
        role="group"
        aria-labelledby={headingId}
        className="grid grid-cols-3 gap-1.5"
      >
        {chartTypes.map((ct) => {
          const on = chartType === ct.value;
          return (
            <button
              key={ct.value}
              type="button"
              aria-pressed={on}
              onClick={() => setChartType(ct.value)}
              className={`flex cursor-pointer flex-col items-center gap-1 rounded-md border px-0.5 pt-2 pb-1.5 text-[0.6875rem] leading-tight whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                on
                  ? "border-primary bg-primary/8 text-primary"
                  : "border-transparent text-base-content/75 hover:border-base-content/15 hover:bg-base-100/70 hover:text-base-content"
              }`}
            >
              <svg
                viewBox="0 0 28 20"
                width="28"
                height="20"
                aria-hidden="true"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {icons[ct.value]}
              </svg>
              {ct.label}
            </button>
          );
        })}
      </div>
      <label
        className={`flex items-center gap-2 text-[0.8125rem] min-h-6 ${isBar ? "cursor-pointer" : "text-base-content/40"}`}
        title={
          isBar
            ? "Lay the bars on their side, with row labels down the left"
            : "Only bar charts can lie on their side"
        }
      >
        <input
          type="checkbox"
          checked={horizontal}
          disabled={!isBar}
          onChange={(e) => setHorizontal(e.target.checked)}
          className="accent-primary w-4 h-4"
        />
        Horizontal bars
      </label>
    </section>
  );
}
