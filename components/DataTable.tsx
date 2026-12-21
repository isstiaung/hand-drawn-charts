"use client";

import { useEffect, useReducer, useRef, useState } from "react";
import { rowDragIdle, rowDragTransition } from "@/lib/machines/rowDrag";
import { LIMITS } from "@/lib/snapshot";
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

  const moveRow = useChartStore((s) => s.moveRow);
  const [drag, dispatch] = useReducer(rowDragTransition, rowDragIdle);
  const body = useRef<HTMLTableSectionElement>(null);
  const [moved, setMoved] = useState("");
  const dragging = drag.status === "dragging";

  // Escape puts the row back where it was
  useEffect(() => {
    if (!dragging) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") dispatch({ type: "END" });
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [dragging]);

  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= rows.length) return;
    moveRow(from, to);
    setMoved(
      `Moved ${rows[from].label || "the row"} to ${to + 1} of ${rows.length}`
    );
    // Rows are drawn by place, so the handle to keep hold of is the new one
    body.current
      ?.querySelectorAll<HTMLElement>("[data-row-handle]")
      [to]?.focus();
  };

  /** The row at a height on the screen, or the nearest end */
  const rowAt = (y: number) => {
    const at = Array.from(body.current?.rows ?? []).findIndex(
      (row) => y < row.getBoundingClientRect().bottom
    );
    return at < 0 ? rows.length - 1 : at;
  };

  const handleProps = (
    row: number
  ): React.ButtonHTMLAttributes<HTMLButtonElement> => ({
    onPointerDown: (e) => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      dispatch({ type: "START", row });
    },
    onPointerMove: (e) => {
      if (dragging) dispatch({ type: "OVER", row: rowAt(e.clientY) });
    },
    onPointerUp: () => {
      if (drag.status === "dragging") move(drag.from, drag.to);
      dispatch({ type: "END" });
    },
    onPointerCancel: () => dispatch({ type: "END" }),
    onKeyDown: (e) => {
      const by = { ArrowUp: -1, ArrowDown: 1 }[e.key];
      if (by === undefined || dragging) return;
      e.preventDefault();
      move(row, row + by);
    },
  });

  /** Where the dragged row would land, as a line on that row's edge */
  const dropClass = (row: number) => {
    if (drag.status !== "dragging") return "";
    if (row === drag.from) return "opacity-40";
    if (row !== drag.to) return "";
    return drag.to < drag.from
      ? "shadow-[inset_0_2px_0_var(--color-primary)]"
      : "shadow-[inset_0_-2px_0_var(--color-primary)]";
  };
  const full = {
    rows: rows.length >= LIMITS.rows,
    series: seriesNames.length >= LIMITS.series,
  };

  return (
    <div
      data-machine="row-drag"
      data-state={drag.status}
      className="overflow-x-auto rounded-md bg-base-100 p-1 ring-1 ring-base-content/8"
    >
      <p role="status" className="sr-only">
        {moved}
      </p>
      <table className="table table-xs [&_td]:px-0.5 [&_th]:px-0.5">
        <thead>
          <tr>
            <th>
              <span className="sr-only">Move</span>
            </th>
            <th className="text-xs pl-2!">Label</th>
            {timeline && <th className="text-xs pl-2!">Track</th>}
            {seriesNames.map((name, i) => (
              <th key={i} className="relative">
                <input
                  type="text"
                  value={name}
                  aria-label={`Series ${i + 1} name`}
                  maxLength={LIMITS.textLength}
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
                disabled={full.series}
                className="btn btn-ghost btn-xs btn-square text-primary"
                title={
                  full.series
                    ? `A chart holds up to ${LIMITS.series} series`
                    : "Add series"
                }
                aria-label="Add series"
              >
                +
              </button>
            </th>
          </tr>
        </thead>
        <tbody ref={body}>
          {rows.map((row, rowIdx) => (
            <tr key={rowIdx} className={dropClass(rowIdx)}>
              <td className="w-5">
                {rows.length > 1 && (
                  <button
                    type="button"
                    data-row-handle
                    {...handleProps(rowIdx)}
                    className={`btn btn-ghost btn-xs w-5 touch-none px-0! text-base-content/35 hover:text-base-content ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
                    title="Drag to move, or press ↑ or ↓"
                    aria-label={`Move ${row.label || `row ${rowIdx + 1}`}: press up or down`}
                  >
                    <svg
                      viewBox="0 0 8 12"
                      width="8"
                      height="12"
                      aria-hidden="true"
                      fill="currentColor"
                    >
                      {[2, 6, 10].flatMap((y) =>
                        [2, 6].map((x) => (
                          <circle key={`${x}-${y}`} cx={x} cy={y} r="1" />
                        ))
                      )}
                    </svg>
                  </button>
                )}
              </td>
              <td>
                <input
                  type="text"
                  value={row.label}
                  aria-label={`Row ${rowIdx + 1} label`}
                  maxLength={LIMITS.textLength}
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
                    maxLength={LIMITS.textLength}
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
        disabled={full.rows}
        title={
          full.rows ? `A chart holds up to ${LIMITS.rows} rows` : undefined
        }
        className="btn btn-sm btn-ghost mt-1 w-full border-dashed! border-base-content/20! text-pencil hover:text-base-content"
      >
        + Add row
      </button>
    </div>
  );
}
