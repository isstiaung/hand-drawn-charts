"use client";

import { useId } from "react";
import { isHorizontal } from "@/lib/snapshot";
import { useChartStore } from "@/lib/store";
import type { ChartType } from "@/lib/types";

const chartTypes: { value: ChartType; label: string }[] = [
  { value: "grouped-bar", label: "Grouped Bar" },
  { value: "stacked-bar", label: "Stacked Bar" },
  { value: "line", label: "Line" },
];

export default function ChartTypeSelector() {
  const chartType = useChartStore((s) => s.chartType);
  const setChartType = useChartStore((s) => s.setChartType);
  const horizontal = useChartStore(isHorizontal);
  const setHorizontal = useChartStore((s) => s.setHorizontal);
  const isLine = chartType === "line";
  const headingId = useId();

  return (
    <div className="flex flex-col gap-1">
      <h2 id={headingId} className="text-sm font-bold">
        Chart Type
      </h2>
      <div
        role="group"
        aria-labelledby={headingId}
        className="join join-vertical w-full"
      >
        {chartTypes.map((ct) => (
          <button
            key={ct.value}
            type="button"
            aria-pressed={chartType === ct.value}
            className={`btn join-item btn-sm ${
              chartType === ct.value ? "btn-primary" : "btn-outline"
            }`}
            onClick={() => setChartType(ct.value)}
          >
            {ct.label}
          </button>
        ))}
      </div>
      <label
        className={`flex items-center gap-2 text-sm mt-1 ${isLine ? "opacity-50" : "cursor-pointer"}`}
        title={
          isLine
            ? "Line charts stay upright"
            : "Lay the bars on their side, with row labels down the left"
        }
      >
        <input
          type="checkbox"
          checked={horizontal}
          disabled={isLine}
          onChange={(e) => setHorizontal(e.target.checked)}
          className="accent-primary w-4 h-4"
        />
        Horizontal bars
      </label>
    </div>
  );
}
