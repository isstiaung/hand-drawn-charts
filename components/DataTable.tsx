"use client";

import { useEffect, useRef, useState } from "react";
import { useChartStore } from "@/lib/store";

const show = (value: number | null) => (value === null ? "" : String(value));

/**
 * Number input that keeps its raw text while focused, so typing "-" doesn't
 * snap to 0 mid-edit. Commits every valid parse; clearing the cell commits
 * an empty one (no value: nothing drawn for it). Normalizes back to the
 * stored value on blur.
 */
function NumberCell({
  value,
  onCommit,
  ariaLabel,
}: {
  value: number | null;
  onCommit: (value: number | null) => void;
  ariaLabel: string;
}) {
  const [text, setText] = useState(show(value));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setText(show(value));
  }, [value]);

  return (
    <input
      type="number"
      inputMode="decimal"
      value={text}
      aria-label={ariaLabel}
      className="input input-xs input-ghost w-full min-w-[3rem]"
      onFocus={() => {
        focused.current = true;
      }}
      onBlur={(e) => {
        focused.current = false;
        const input = e.currentTarget;
        // "-" then cleared reports "" both times, so no change fired: a
        // cell left truly empty is a gap
        if (input.value.trim() === "" && !input.validity.badInput) {
          if (value !== null) onCommit(null);
          setText("");
          return;
        }
        setText(show(value));
      }}
      onChange={(e) => {
        setText(e.target.value);
        if (e.target.value.trim() === "") {
          // A number input reports a half-typed "-" or "5e" as blank too;
          // only a cell that's really empty is a gap
          if (!e.target.validity.badInput) onCommit(null);
          return;
        }
        const parsed = parseFloat(e.target.value);
        if (Number.isFinite(parsed)) onCommit(parsed);
      }}
    />
  );
}

export default function DataTable() {
  const rows = useChartStore((s) => s.rows);
  const seriesNames = useChartStore((s) => s.seriesNames);
  const setSeriesName = useChartStore((s) => s.setSeriesName);
  const setRowLabel = useChartStore((s) => s.setRowLabel);
  const setCellValue = useChartStore((s) => s.setCellValue);
  const addRow = useChartStore((s) => s.addRow);
  const deleteRow = useChartStore((s) => s.deleteRow);
  const addSeries = useChartStore((s) => s.addSeries);
  const deleteSeries = useChartStore((s) => s.deleteSeries);
  const setRowTrack = useChartStore((s) => s.setRowTrack);
  // A timeline's rows can sit in lanes, named in a Track column
  const timeline = useChartStore((s) => s.chartType === "timeline");

  return (
    <div className="overflow-x-auto rounded-md bg-base-100 p-1 ring-1 ring-base-content/8">
      <table className="table table-xs [&_td]:px-0.5 [&_th]:px-0.5">
        <thead>
          <tr>
            <th className="text-xs pl-2!">Label</th>
            {timeline && <th className="text-xs pl-2!">Track</th>}
            {seriesNames.map((name, i) => (
              <th key={i} className="relative">
                <input
                  type="text"
                  value={name}
                  aria-label={`Series ${i + 1} name`}
                  onChange={(e) => setSeriesName(i, e.target.value)}
                  className="input input-xs input-ghost w-full min-w-[3.5rem] font-bold"
                />
                {seriesNames.length > 1 && (
                  <button
                    type="button"
                    onClick={() => deleteSeries(i)}
                    className="btn btn-ghost btn-xs btn-square absolute -top-1.5 -right-1 text-base-content/35 hover:text-error"
                    title="Delete series"
                    aria-label={`Delete series ${name || i + 1}`}
                  >
                    ×
                  </button>
                )}
              </th>
            ))}
            <th>
              <button
                type="button"
                onClick={addSeries}
                className="btn btn-ghost btn-xs btn-square text-primary"
                title="Add series"
                aria-label="Add series"
              >
                +
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIdx) => (
            <tr key={rowIdx}>
              <td>
                <input
                  type="text"
                  value={row.label}
                  aria-label={`Row ${rowIdx + 1} label`}
                  onChange={(e) => setRowLabel(rowIdx, e.target.value)}
                  className="input input-xs input-ghost w-full min-w-[5rem]"
                />
              </td>
              {timeline && (
                <td>
                  <input
                    type="text"
                    value={row.track ?? ""}
                    placeholder="—"
                    aria-label={`Row ${rowIdx + 1} track`}
                    onChange={(e) => setRowTrack(rowIdx, e.target.value)}
                    className="input input-xs input-ghost w-full min-w-[4rem]"
                  />
                </td>
              )}
              {row.values.map((value, colIdx) => (
                <td key={colIdx}>
                  <NumberCell
                    value={value}
                    ariaLabel={`${seriesNames[colIdx] ?? `Series ${colIdx + 1}`} value for ${row.label || `row ${rowIdx + 1}`}`}
                    onCommit={(v) => setCellValue(rowIdx, colIdx, v)}
                  />
                </td>
              ))}
              <td>
                {rows.length > 1 && (
                  <button
                    type="button"
                    onClick={() => deleteRow(rowIdx)}
                    className="btn btn-ghost btn-xs btn-square text-base-content/35 hover:text-error"
                    title="Delete row"
                    aria-label={`Delete row ${row.label || rowIdx + 1}`}
                  >
                    ×
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button
        type="button"
        onClick={addRow}
        className="btn btn-sm btn-ghost mt-1 w-full border-dashed! border-base-content/20! text-pencil hover:text-base-content"
      >
        + Add row
      </button>
    </div>
  );
}
