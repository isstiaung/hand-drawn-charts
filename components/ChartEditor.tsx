"use client";

import { useState } from "react";
import { isHorizontal } from "@/lib/snapshot";
import { isPartChart } from "@/lib/types";
import { useStorageStatus } from "@/lib/storage";
import { useChartStore } from "@/lib/store";
import ChartCanvas from "./ChartCanvas";
import ChartLibrary from "./ChartLibrary";
import ChartTypeSelector from "./ChartTypeSelector";
import ChartOptionsPanel from "./ChartOptionsPanel";
import DataTable from "./DataTable";
import NotesEditor from "./NotesEditor";
import CsvImport from "./CsvImport";
import ExportButton from "./ExportButton";
import ShareButton from "./ShareButton";
import CopyForBlogButton from "./CopyForBlogButton";
import DebouncedInput from "./DebouncedInput";
import {
  useLibraryAutosave,
  useSharedChartLink,
  useUndoShortcuts,
} from "./hooks";

export default function ChartEditor() {
  const title = useChartStore((s) => s.title);
  const xLabel = useChartStore((s) => s.xLabel);
  const yLabel = useChartStore((s) => s.yLabel);
  const setTitle = useChartStore((s) => s.setTitle);
  const setXLabel = useChartStore((s) => s.setXLabel);
  const setYLabel = useChartStore((s) => s.setYLabel);
  // Each box titles the axis on its side: with bars on their side the rows
  // run down the left, so the left box names them (xLabel)
  // Rows run down the left on sideways bars and timelines
  const horizontal = useChartStore(
    (s) => isHorizontal(s) || s.chartType === "timeline"
  );
  const parts = useChartStore((s) => isPartChart(s.chartType));
  const left = horizontal
    ? { value: xLabel, onChange: setXLabel }
    : { value: yLabel, onChange: setYLabel };
  const bottom = horizontal
    ? { value: yLabel, onChange: setYLabel }
    : { value: xLabel, onChange: setXLabel };

  useUndoShortcuts();
  useLibraryAutosave();
  const [sharedLink, dismissSharedLink, restoreMyChart] = useSharedChartLink();
  const storage = useStorageStatus((s) => s.status);
  const [storageNoticeDismissed, setStorageNoticeDismissed] = useState(false);

  return (
    <div
      className="min-h-screen bg-base-200 p-4"
      data-machine="app"
      data-state="ready"
      data-storage={storage}
    >
      <header className="text-center mb-4 max-w-7xl mx-auto">
        <div className="flex items-center justify-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.svg" alt="" className="w-9 h-9" />
          <h1 className="text-2xl font-bold">Hand Drawn Charts</h1>
        </div>
        <p className="text-sm text-base-content/60">
          Create sketchy, hand-drawn style charts. Import CSV, edit data live,
          and export.
        </p>
      </header>

      {sharedLink.status !== "idle" && (
        <div
          role="status"
          data-machine="shared-link"
          data-state={sharedLink.status}
          className={`alert ${sharedLink.status === "broken" ? "alert-error" : "alert-info"} max-w-7xl mx-auto mb-4`}
        >
          <span>
            {sharedLink.status === "opening"
              ? "Opening the shared chart…"
              : sharedLink.status === "opened"
                ? "Opened a shared chart, saved as a new chart in My Charts. Yours is kept too."
                : "That share link couldn't be read. It may be incomplete."}
          </span>
          <div className="flex gap-2">
            {sharedLink.status === "opened" && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={restoreMyChart}
              >
                Back to My Chart
              </button>
            )}
            {sharedLink.status !== "opening" && (
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={dismissSharedLink}
              >
                Dismiss
              </button>
            )}
          </div>
        </div>
      )}

      {storage === "unsaved" && !storageNoticeDismissed && (
        <div
          role="status"
          className="alert alert-warning max-w-7xl mx-auto mb-4"
        >
          <span>
            This browser isn&apos;t letting the site save, so your chart will be
            gone when you close the tab. Export it or copy a share link to keep
            it.
          </span>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => setStorageNoticeDismissed(true)}
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr_300px] gap-4 max-w-7xl mx-auto">
        {/* Left sidebar - controls */}
        <div className="flex flex-col gap-4 order-2 lg:order-1">
          <div className="card bg-base-100 shadow-sm p-4">
            <ChartTypeSelector />
          </div>
          <div className="card bg-base-100 shadow-sm p-4">
            <ChartOptionsPanel />
          </div>
          <div className="card bg-base-100 shadow-sm p-4">
            <ChartLibrary />
          </div>
          <div className="card bg-base-100 shadow-sm p-4 flex flex-col gap-2">
            <ExportButton />
            <ShareButton />
            <CopyForBlogButton />
          </div>
        </div>

        {/* Center - chart */}
        <div className="flex flex-col gap-2 order-1 lg:order-2 min-w-0">
          <DebouncedInput
            value={title}
            onChange={setTitle}
            placeholder="Chart Title"
            aria-label="Chart title"
            className="input w-full text-center text-lg font-bold"
          />
          <div className="flex items-stretch gap-2">
            {/* A donut or waffle has no axes to title */}
            {!parts && (
              <div className="flex items-center justify-center w-8">
                <DebouncedInput
                  value={left.value}
                  onChange={left.onChange}
                  placeholder="Y Axis"
                  aria-label="Y axis label"
                  className="input input-sm text-center origin-center -rotate-90 w-40"
                />
              </div>
            )}
            {/* min-w-0: a flex item won't shrink below the chart it holds, so
                without it the chart could never redraw narrower */}
            <div className="flex-1 min-w-0">
              <ChartCanvas />
            </div>
          </div>
          {!parts && (
            <DebouncedInput
              value={bottom.value}
              onChange={bottom.onChange}
              placeholder="X Axis Label"
              aria-label="X axis label"
              className="input input-sm w-full text-center"
            />
          )}
        </div>

        {/* Right sidebar - data */}
        <div className="flex flex-col gap-4 order-3">
          <div className="card bg-base-100 shadow-sm p-4">
            <CsvImport />
          </div>
          <div className="card bg-base-100 shadow-sm p-4 overflow-hidden">
            <h2 className="text-sm font-bold mb-2">Chart Data</h2>
            <DataTable />
          </div>
          <div className="card bg-base-100 shadow-sm p-4">
            <NotesEditor />
          </div>
        </div>
      </div>
    </div>
  );
}
