"use client";

import { useState } from "react";
import { useChartStore } from "@/lib/store";
import type { SortKey } from "@/lib/types";
import Popover from "./Popover";

/** Puts the table's rows, and so the chart's, in order */
export default function SortRows() {
  const seriesNames = useChartStore((s) => s.seriesNames);
  const enough = useChartStore((s) => s.rows.length > 1);
  const sortRows = useChartStore((s) => s.sortRows);
  const [chosen, setChosen] = useState<SortKey>(0);
  // The series it was sorted by may have gone
  const by =
    typeof chosen === "number" && chosen >= seriesNames.length ? 0 : chosen;
  const [up, down] =
    by === "label" ? ["A to Z", "Z to A"] : ["Low to high", "High to low"];

  return (
    <Popover
      label="Sort"
      buttonClassName="btn btn-xs"
      panelClassName="popover-panel right-0 flex w-52 flex-col gap-2 p-3"
      disabled={!enough}
    >
      {(close) => {
        const sort = (descending: boolean) => {
          sortRows(by, descending);
          close();
        };
        return (
          <>
            <label className="field-label mb-0! flex flex-col gap-1">
              Sort rows by
              <select
                value={String(by)}
                onChange={({ target: { value } }) =>
                  setChosen(
                    value === "total" || value === "label"
                      ? value
                      : Number(value)
                  )
                }
                className="select select-sm w-full"
              >
                {seriesNames.map((name, i) => (
                  <option key={i} value={i}>
                    {name || `Series ${i + 1}`}
                  </option>
                ))}
                {seriesNames.length > 1 && <option value="total">Total</option>}
                <option value="label">Label</option>
              </select>
            </label>
            <div className="join">
              <button
                type="button"
                onClick={() => sort(by !== "label")}
                className="btn btn-sm join-item flex-1 px-1!"
              >
                {by === "label" ? up : down}
              </button>
              <button
                type="button"
                onClick={() => sort(by === "label")}
                className="btn btn-sm join-item flex-1 px-1!"
              >
                {by === "label" ? down : up}
              </button>
            </div>
          </>
        );
      }}
    </Popover>
  );
}
