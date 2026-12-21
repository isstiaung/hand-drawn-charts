"use client";

import { useState } from "react";
import { LIMITS, isHorizontal } from "@/lib/snapshot";
import { isPartChart } from "@/lib/types";
import { useStorageStatus } from "@/lib/storage";
import { redo, undo, useChartStore } from "@/lib/store";
import { needsBackup, useBackedUp, useLibrary } from "@/lib/library";
import { useStore } from "zustand";
import ChartCanvas from "./ChartCanvas";
import ChartLibrary from "./ChartLibrary";
import ChartTypeSelector from "./ChartTypeSelector";
import ChartOptionsPanel, { ChartExtrasPanel } from "./ChartOptionsPanel";
import Popover from "./Popover";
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

  const canUndo = useStore(
    useChartStore.temporal,
    (s) => s.pastStates.length > 0
  );
  const canRedo = useStore(
    useChartStore.temporal,
    (s) => s.futureStates.length > 0
  );

  // A quiet reminder on My Charts while charts aren't backed up
  const charts = useLibrary((s) => s.charts);
  const backedUpAt = useBackedUp((s) => s.at);
  const remindBackup = needsBackup(charts, backedUpAt);

  useUndoShortcuts();
  useLibraryAutosave();
  const [sharedLink, dismissSharedLink, restoreMyChart] = useSharedChartLink();
  const storage = useStorageStatus((s) => s.status);
  const [storageNoticeDismissed, setStorageNoticeDismissed] = useState(false);

  return (
    <div
      className="desk min-h-screen"
      data-machine="app"
      data-state="ready"
      data-storage={storage}
    >
      <header className="sticky top-0 z-20 border-b border-base-300 bg-base-200/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-2 gap-y-2 px-4 py-2">
          <h1 className="flex shrink-0 items-center gap-2 text-[0.9375rem] font-semibold">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.svg" alt="" className="size-7" />
            <span className="hidden md:inline">Hand Drawn Charts</span>
          </h1>
          <span
            aria-hidden="true"
            className="mx-1 hidden h-5 w-px bg-base-300 md:block"
          />
          <Popover
            label={
              <>
                My Charts
                {remindBackup && (
                  <span
                    className="size-2 rounded-full bg-[oklch(72%_0.16_70)] ring-2 ring-base-200"
                    title="Some charts aren't backed up"
                  >
                    <span className="sr-only"> (not backed up)</span>
                  </span>
                )}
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
            buttonClassName="btn btn-sm btn-ghost"
            panelClassName="popover-panel left-0 w-[min(20rem,calc(100vw-2rem))]"
          >
            {(close) => <ChartLibrary onDone={close} />}
          </Popover>
          {/* The chart's title is its name in My Charts too */}
          <DebouncedInput
            value={title}
            onChange={setTitle}
            maxLength={LIMITS.textLength}
            placeholder="Untitled chart"
            aria-label="Chart title"
            className="input input-sm input-quiet min-w-0 flex-1 basis-40 text-[0.9375rem] font-semibold sm:max-w-md"
          />
          <div className="ml-auto flex w-full items-center gap-1 sm:w-auto">
            <button
              type="button"
              onClick={undo}
              disabled={!canUndo}
              aria-label="Undo"
              title="Undo (Ctrl+Z / ⌘Z)"
              className="btn btn-sm btn-ghost btn-square"
            >
              <svg
                viewBox="0 0 16 16"
                width="16"
                height="16"
                aria-hidden="true"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M5.5 3.2L2.6 6.1l2.9 2.8" />
                <path d="M2.8 6.1h6.6c2.2 0 3.9 1.6 3.9 3.6s-1.7 3.5-3.9 3.5H7.2" />
              </svg>
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={!canRedo}
              aria-label="Redo"
              title="Redo (Ctrl+Shift+Z / ⌘⇧Z)"
              className="btn btn-sm btn-ghost btn-square"
            >
              <svg
                viewBox="0 0 16 16"
                width="16"
                height="16"
                aria-hidden="true"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M10.5 3.2l2.9 2.9-2.9 2.8" />
                <path d="M13.2 6.1H6.6c-2.2 0-3.9 1.6-3.9 3.6s1.7 3.5 3.9 3.5h2.2" />
              </svg>
            </button>
            <span aria-hidden="true" className="mx-1 h-5 w-px bg-base-300" />
            <div className="ml-auto flex items-center gap-1 sm:ml-0">
              <ShareButton />
              <CopyForBlogButton />
              <ExportButton />
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-3 py-4 sm:p-4">
        {sharedLink.status !== "idle" && (
          <div
            role="status"
            data-machine="shared-link"
            data-state={sharedLink.status}
            className={`alert ${sharedLink.status === "broken" ? "alert-error" : "alert-info"} mb-4`}
          >
            <span>
              {sharedLink.status === "opening"
                ? "Opening the shared chart…"
                : sharedLink.status === "opened"
                  ? "Opened a shared chart. It's in My Charts, and the chart you had is kept."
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
          <div role="status" className="alert alert-warning mb-4">
            <span>
              This browser isn&apos;t letting the site save, so your chart will
              be gone when you close the tab. Export it or copy a share link to
              keep it.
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

        <div className="grid grid-cols-1 gap-x-8 gap-y-6 lg:grid-cols-[15rem_minmax(0,1fr)_19rem]">
          {/* The chart, on its sheet of paper; first on a phone */}
          <div className="paper group/paper min-w-0 p-2 sm:p-4 lg:col-start-2 lg:row-start-1 lg:self-start">
            <div className="flex items-stretch gap-1">
              {/* A donut or waffle has no axes to title */}
              {!parts && (
                <div className="flex w-7 shrink-0 items-center justify-center">
                  <DebouncedInput
                    value={left.value}
                    onChange={left.onChange}
                    maxLength={LIMITS.textLength}
                    placeholder="Y axis label"
                    aria-label="Y axis label"
                    className="axis-field input input-xs input-quiet w-44 origin-center -rotate-90 text-center text-pencil"
                  />
                </div>
              )}
              {/* min-w-0: a flex item won't shrink below the chart it holds, so
                  without it the chart could never redraw narrower */}
              <div className="min-w-0 flex-1">
                <ChartCanvas />
              </div>
            </div>
            {!parts && (
              <DebouncedInput
                value={bottom.value}
                onChange={bottom.onChange}
                maxLength={LIMITS.textLength}
                placeholder="X axis label"
                aria-label="X axis label"
                className="axis-field input input-xs input-quiet mt-1 w-full text-center text-pencil"
              />
            )}
          </div>

          {/* The data: beside the chart, and next on a phone */}
          <div className="flex min-w-0 flex-col gap-6 lg:col-start-3 lg:row-start-1">
            <CsvImport>
              <DataTable />
            </CsvImport>
            <NotesEditor />
          </div>

          {/* How it's drawn */}
          <aside className="flex flex-col gap-5 lg:col-start-1 lg:row-start-1">
            <ChartTypeSelector />
            <ChartOptionsPanel />
            <ChartExtrasPanel />
          </aside>
        </div>
      </main>
    </div>
  );
}
