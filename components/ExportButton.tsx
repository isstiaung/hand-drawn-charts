"use client";

import { useCallback, useEffect, useReducer, useState } from "react";
import {
  EXPORT_SIZES,
  ExportError,
  exportChart,
  type ExportFormat,
  type ExportOptions,
  type ExportSize,
} from "@/lib/export";
import { exportIdle, exportTransition } from "@/lib/machines/exportFlow";
import { pickSnapshot } from "@/lib/snapshot";
import { useChartStore } from "@/lib/store";
import { useAfter } from "./hooks";
import Popover from "./Popover";

const formats: { value: ExportFormat; label: string }[] = [
  { value: "png", label: "PNG" },
  { value: "svg", label: "SVG" },
  { value: "jpeg", label: "JPEG" },
];

export default function ExportButton() {
  const [state, dispatch] = useReducer(exportTransition, exportIdle);
  const [options, setOptions] = useState<ExportOptions>({
    size: "shown",
    transparent: false,
  });
  const exporting = state.status === "exporting";

  // The export runs as the effect of entering `exporting`; a second click
  // meanwhile is a START the machine ignores, so it makes no second file.
  // The options can't change while it runs: their controls are disabled
  useEffect(() => {
    if (state.status !== "exporting") return;
    exportChart(
      state.format,
      pickSnapshot(useChartStore.getState()),
      options
    ).then(
      () => dispatch({ type: "DONE" }),
      (err) => {
        console.error("Export failed:", err);
        dispatch({
          type: "FAILED",
          message:
            err instanceof ExportError
              ? err.message
              : "Export failed. Please try again.",
        });
      }
    );
    // Only entering `exporting` starts one
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const dismiss = useCallback(() => dispatch({ type: "DISMISS" }), []);
  useAfter(
    state.status === "failed" || state.status === "copied" ? state : null,
    5000,
    dismiss
  );

  return (
    <div data-machine="export" data-state={state.status} aria-busy={exporting}>
      <Popover
        label={
          <>
            {!exporting
              ? "Export"
              : state.format === "clipboard"
                ? "Copying…"
                : `Exporting ${state.format.toUpperCase()}…`}
            <svg
              viewBox="0 0 12 12"
              width="10"
              height="10"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            >
              <path d="M2.5 4.5l3.5 3.2 3.6-3.3" />
            </svg>
          </>
        }
        buttonClassName="btn btn-sm btn-secondary"
        panelClassName="popover-panel right-0 flex w-60 flex-col gap-3 p-3"
      >
        {(close) => {
          const start = (format: ExportFormat) => {
            close();
            dispatch({ type: "START", format });
          };
          return (
            <>
              <label className="field-label mb-0! flex flex-col gap-1">
                Size
                <select
                  value={options.size}
                  disabled={exporting}
                  onChange={(e) =>
                    setOptions({
                      ...options,
                      size: e.target.value as ExportSize,
                    })
                  }
                  className="select select-sm w-full"
                >
                  {Object.entries(EXPORT_SIZES).map(([value, { label }]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex min-h-6 cursor-pointer items-center gap-2 text-[0.8125rem]">
                <input
                  type="checkbox"
                  checked={options.transparent}
                  disabled={exporting}
                  onChange={(e) =>
                    setOptions({ ...options, transparent: e.target.checked })
                  }
                  className="size-4 accent-primary"
                />
                Transparent background
              </label>
              <div className="flex flex-col gap-1.5">
                <div className="join">
                  {formats.map((f) => (
                    <button
                      key={f.value}
                      type="button"
                      disabled={exporting}
                      onClick={() => start(f.value)}
                      className="btn btn-sm join-item flex-1"
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => start("clipboard")}
                  className="btn btn-sm"
                  title="Copy the chart as a PNG, to paste into a message or a document"
                >
                  Copy image
                </button>
              </div>
              {options.transparent && (
                <p className="hint">JPEG is always on white.</p>
              )}
            </>
          );
        }}
      </Popover>

      {(state.status === "failed" || state.status === "copied") && (
        <div className="fixed right-4 bottom-4 z-50">
          {state.status === "failed" ? (
            <div role="alert" className="alert alert-error text-sm">
              {state.message}
            </div>
          ) : (
            <div role="status" className="alert alert-info text-sm">
              Image copied. Paste it anywhere that takes pictures.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
