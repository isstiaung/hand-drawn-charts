"use client";

import { useId } from "react";
import { LIMITS, axisBlocker } from "@/lib/snapshot";
import { useChartStore } from "@/lib/store";
import DebouncedInput from "./DebouncedInput";
import OptionalNumber from "./OptionalNumber";

/** The value axis: its unit, and where it starts and ends */
export default function AxisControls() {
  const unit = useChartStore((s) => s.unit);
  const unitBefore = useChartStore((s) => s.unitBefore);
  const unitTicks = useChartStore((s) => s.unitTicks);
  const min = useChartStore((s) => s.min);
  const max = useChartStore((s) => s.max);
  const setUnit = useChartStore((s) => s.setUnit);
  const setUnitBefore = useChartStore((s) => s.setUnitBefore);
  const setUnitTicks = useChartStore((s) => s.setUnitTicks);
  const setAxisEnd = useChartStore((s) => s.setAxisEnd);
  const blocker = useChartStore(axisBlocker);
  // Only bars are measured from zero, so their axis can't leave it out
  const bars = useChartStore(
    (s) => s.chartType === "grouped-bar" || s.chartType === "stacked-bar"
  );
  const unitId = useId();
  const minId = useId();
  const maxId = useId();
  const hintId = useId();
  const hint =
    blocker !== null
      ? `${blocker} The axis fits the data until then.`
      : bars && min !== null && min > 0
        ? "Bars are measured from 0, so the axis still starts there."
        : null;

  return (
    <div className="flex flex-col gap-2">
      <div>
        <label htmlFor={unitId} className="field-label">
          Unit
        </label>
        <DebouncedInput
          id={unitId}
          value={unit}
          onChange={setUnit}
          maxLength={LIMITS.unitLength}
          placeholder="%, $, km, books"
          className="input input-sm w-full"
        />
      </div>
      {unit.trim() !== "" && (
        <div className="grid grid-cols-2 gap-1">
          <select
            aria-label="Unit position"
            value={unitBefore === null ? "" : unitBefore ? "before" : "after"}
            onChange={(e) =>
              setUnitBefore(
                e.target.value === "" ? null : e.target.value === "before"
              )
            }
            className="select select-sm w-full"
          >
            <option value="">Auto side</option>
            <option value="before">Before</option>
            <option value="after">After</option>
          </select>
          <select
            aria-label="Which numbers carry the unit"
            value={unitTicks ?? ""}
            onChange={(e) =>
              setUnitTicks((e.target.value || null) as typeof unitTicks)
            }
            className="select select-sm w-full"
          >
            <option value="">Auto ticks</option>
            <option value="all">Every tick</option>
            <option value="last">Last tick</option>
          </select>
        </div>
      )}
      <div
        className="grid grid-cols-2 gap-1"
        role="group"
        aria-label="Axis range"
        aria-describedby={hint ? hintId : undefined}
      >
        <div>
          <label htmlFor={minId} className="field-label">
            Axis from
          </label>
          <OptionalNumber
            id={minId}
            value={min}
            placeholder="Auto"
            onChange={(value) => setAxisEnd("min", value)}
          />
        </div>
        <div>
          <label htmlFor={maxId} className="field-label">
            to
          </label>
          <OptionalNumber
            id={maxId}
            value={max}
            placeholder="Auto"
            onChange={(value) => setAxisEnd("max", value)}
          />
        </div>
      </div>
      {hint && (
        <p id={hintId} role="status" className="text-xs text-warning-content">
          {hint}
        </p>
      )}
    </div>
  );
}
