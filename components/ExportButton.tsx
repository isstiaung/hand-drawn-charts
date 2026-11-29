"use client";

import { useCallback, useEffect, useReducer } from "react";
import { exportChart, type ExportFormat } from "@/lib/export";
import { exportIdle, exportTransition } from "@/lib/machines/exportFlow";
import { useChartStore } from "@/lib/store";
import { useAfter } from "./hooks";

const formats: { value: ExportFormat; label: string }[] = [
  { value: "png", label: "PNG" },
  { value: "svg", label: "SVG" },
  { value: "jpeg", label: "JPEG" },
];

export default function ExportButton() {
  const [state, dispatch] = useReducer(exportTransition, exportIdle);
  const exporting = state.status === "exporting";

  // The export runs as the effect of entering `exporting`; a second click
  // meanwhile is a START the machine ignores, so it makes no second file
  useEffect(() => {
    if (state.status !== "exporting") return;
    const { title, font } = useChartStore.getState();
    exportChart(state.format, title, font).then(
      () => dispatch({ type: "DONE" }),
      (err) => {
        console.error("Export failed:", err);
        dispatch({
          type: "FAILED",
          message: "Export failed. Please try again.",
        });
      }
    );
  }, [state]);

  const dismiss = useCallback(() => dispatch({ type: "DISMISS" }), []);
  useAfter(state.status === "failed" ? state : null, 5000, dismiss);

  return (
    <div
      className="dropdown dropdown-end w-full"
      data-machine="export"
      data-state={state.status}
    >
      <div
        tabIndex={0}
        role="button"
        aria-haspopup="menu"
        aria-disabled={exporting}
        aria-busy={exporting}
        className="btn btn-sm btn-secondary w-full"
      >
        {exporting ? `Exporting ${state.format.toUpperCase()}…` : "Export"}
      </div>
      <ul
        tabIndex={0}
        className="dropdown-content menu bg-base-100 rounded-lg z-10 w-36 p-2 shadow-sm"
      >
        {formats.map((f) => (
          <li key={f.value}>
            <button
              type="button"
              disabled={exporting}
              onClick={() => {
                // The menu opens on focus (.dropdown in globals.css); blurring closes it
                (document.activeElement as HTMLElement | null)?.blur();
                dispatch({ type: "START", format: f.value });
              }}
            >
              {f.label}
            </button>
          </li>
        ))}
      </ul>

      {state.status === "failed" && (
        <div className="fixed right-4 bottom-4 z-50">
          <div role="alert" className="alert alert-error text-sm">
            {state.message}
          </div>
        </div>
      )}
    </div>
  );
}
