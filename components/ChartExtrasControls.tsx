"use client";

import { useId } from "react";
import { LIMITS, isHorizontal, logBlocker } from "@/lib/snapshot";
import { isPartChart } from "@/lib/types";
import { useChartStore } from "@/lib/store";
import type { ChartTarget } from "@/lib/types";
import AxisControls from "./AxisControls";
import DebouncedInput from "./DebouncedInput";
import OptionalNumber from "./OptionalNumber";

/** Running total, log scale, a target line, and the value axis */
export default function ChartExtrasControls() {
  const cumulative = useChartStore((s) => s.cumulative);
  const setCumulative = useChartStore((s) => s.setCumulative);
  const logScale = useChartStore((s) => s.logScale);
  const setLogScale = useChartStore((s) => s.setLogScale);
  const target = useChartStore((s) => s.target);
  const setTarget = useChartStore((s) => s.setTarget);
  const horizontal = useChartStore(isHorizontal);
  const blocker = useChartStore(logBlocker);
  const isLine = useChartStore((s) => s.chartType === "line");
  const parts = useChartStore((s) => isPartChart(s.chartType));
  // A timeline takes only a level target, marking "now"
  const timeline = useChartStore((s) => s.chartType === "timeline");
  const targetId = useId();
  const hintId = useId();

  // Reads the target when it fires, so a debounced label never brings back
  // a value that changed since
  const updateTarget = (change: Partial<ChartTarget>) => {
    const current = useChartStore.getState().target;
    if (current) setTarget({ ...current, ...change });
  };

  // A donut or waffle has no axis for any of these; they come back with one
  if (parts) return null;

  return (
    <div className="flex flex-col gap-2 pb-1">
      {!timeline && (
        <>
          <label className="flex items-center gap-2 text-[0.8125rem] min-h-6 cursor-pointer">
            <input
              type="checkbox"
              checked={cumulative}
              onChange={(e) => setCumulative(e.target.checked)}
              className="accent-primary w-4 h-4"
            />
            Running total
          </label>

          <div>
            <label
              className={`flex items-center gap-2 text-[0.8125rem] min-h-6 ${isLine ? "cursor-pointer" : "text-base-content/40"}`}
              title={
                isLine
                  ? "Space values by order of magnitude"
                  : "Log scale is for line charts"
              }
            >
              <input
                type="checkbox"
                checked={logScale && isLine}
                disabled={!isLine}
                aria-describedby={
                  logScale && blocker && isLine ? hintId : undefined
                }
                onChange={(e) => setLogScale(e.target.checked)}
                className="accent-primary w-4 h-4"
              />
              Log scale
            </label>
            {logScale && isLine && blocker && (
              <p
                id={hintId}
                role="status"
                className="text-xs text-warning-content mt-1"
              >
                {blocker} The chart stays linear until then.
              </p>
            )}
          </div>
        </>
      )}

      <div className="flex flex-col gap-1">
        <label htmlFor={targetId} className="field-label">
          Target
        </label>
        <div className="flex gap-1">
          <OptionalNumber
            id={targetId}
            placeholder="None"
            value={target?.value ?? null}
            onChange={(value) =>
              setTarget(
                value === null
                  ? null
                  : {
                      label: "",
                      as: "level",
                      ...useChartStore.getState().target,
                      value,
                    }
              )
            }
          />
          <select
            aria-label="Target shape"
            // Sideways bars draw any target level, so say so
            value={horizontal || timeline ? "level" : (target?.as ?? "level")}
            disabled={!target}
            onChange={(e) =>
              updateTarget({ as: e.target.value as ChartTarget["as"] })
            }
            className="select select-sm"
          >
            <option value="level">Level</option>
            <option value="pace" disabled={horizontal || timeline}>
              Pace
            </option>
          </select>
        </div>
        <DebouncedInput
          value={target?.label ?? ""}
          onChange={(label) => updateTarget({ label })}
          disabled={!target}
          maxLength={LIMITS.textLength}
          placeholder="Label, e.g. Goal"
          aria-label="Target label"
          className="input input-sm w-full"
        />
      </div>

      <AxisControls />
    </div>
  );
}
