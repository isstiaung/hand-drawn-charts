"use client";

import { useReducer, useRef, useState } from "react";
import { EXAMPLES } from "@/lib/examples";
import { downloadFile } from "@/lib/export";
import {
  MAX_CHARTS,
  deleteChart,
  duplicateChart,
  hasRoom,
  backupJson,
  markBackedUp,
  needsBackup,
  useBackedUp,
  newChart,
  openChart,
  restoreBackup,
  useLibrary,
} from "@/lib/library";
import {
  restoreIdle,
  restoreMessage,
  restoreTransition,
} from "@/lib/machines/restoreFlow";

const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });

/** "just now", "5 minutes ago", "yesterday", then a date */
function edited(at: number, now: number): string {
  const seconds = Math.round((at - now) / 1000);
  if (seconds > -45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes > -60) return relative.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (hours > -24) return relative.format(hours, "hour");
  const days = Math.round(hours / 24);
  if (days > -7) return relative.format(days, "day");
  return new Date(at).toLocaleDateString();
}

/** Downloads every chart as one backup file, named for today */
function exportAll() {
  const url = URL.createObjectURL(
    new Blob([backupJson()], { type: "application/json" })
  );
  const day = new Date().toISOString().slice(0, 10);
  downloadFile(url, `my-charts-${day}.json`);
  markBackedUp();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Every chart kept in this browser (lib/library.ts), newest first. Opening
 * one, or starting a new one, calls onDone (the panel it's in closes).
 */
export default function ChartLibrary({
  onDone = () => {},
}: {
  onDone?: () => void;
}) {
  const charts = useLibrary((s) => s.charts);
  const current = useLibrary((s) => s.current);
  // Delete asks once: the id waiting for "Yes", if any
  const [confirming, setConfirming] = useState<string | null>(null);
  // Restoring a backup reads a file: lib/machines/restoreFlow.ts
  const [restore, dispatch] = useReducer(restoreTransition, restoreIdle);
  const latestRestore = useRef(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const message = restoreMessage(restore);
  const onFile = async (file: File) => {
    const id = ++latestRestore.current;
    dispatch({ type: "START", id, file: file.name });
    try {
      const { added, already } = restoreBackup(await file.text());
      dispatch({ type: "RESTORED", id, added, already });
    } catch (err) {
      dispatch({
        type: "FAILED",
        id,
        message:
          err instanceof Error ? err.message : "That backup couldn't be read.",
      });
    }
  };
  const now = Date.now();
  const backedUpAt = useBackedUp((s) => s.at);
  const remind = needsBackup(charts, backedUpAt, now);
  const room = hasRoom(charts);
  const sorted = [...charts].sort((a, b) => b.updatedAt - a.updatedAt);

  return (
    <div
      className="flex flex-col gap-3"
      data-machine="restore"
      data-state={restore.status}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="panel-title">My Charts</h2>
        <button
          type="button"
          onClick={() => {
            newChart();
            onDone();
          }}
          disabled={!room}
          className="btn btn-sm"
        >
          + New chart
        </button>
      </div>
      <ul className="-mx-2 flex max-h-80 flex-col overflow-y-auto">
        {sorted.map(({ id, chart, updatedAt }) => {
          const name = chart.title.trim() || "Untitled chart";
          const open = id === current;
          return (
            <li
              key={id}
              className={`group flex items-center gap-1 rounded-md px-2 ${open ? "bg-primary/8" : "hover:bg-base-200"}`}
            >
              <button
                type="button"
                onClick={() => {
                  openChart(id);
                  onDone();
                }}
                aria-current={open ? "true" : undefined}
                title={open ? "Open now" : `Open "${name}"`}
                className="flex-1 min-w-0 cursor-pointer py-1.5 text-left"
              >
                <span
                  className={`block truncate text-sm ${open ? "text-primary" : ""}`}
                >
                  {name}
                </span>
                <span className="block text-xs text-pencil">
                  {edited(updatedAt, now)}
                </span>
              </button>
              {confirming === id ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirming(null);
                      deleteChart(id);
                    }}
                    className="btn btn-xs btn-danger"
                  >
                    Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirming(null)}
                    className="btn btn-xs btn-ghost"
                  >
                    Keep
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => duplicateChart(id)}
                    disabled={!room}
                    aria-label={`Duplicate "${name}"`}
                    title="Duplicate"
                    className="btn btn-xs btn-ghost btn-square text-pencil"
                  >
                    ⧉
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirming(id)}
                    aria-label={`Delete "${name}"`}
                    title="Delete"
                    className="btn btn-xs btn-ghost btn-square text-pencil hover:text-error"
                  >
                    ×
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ul>
      {room && (
        <details className="group">
          <summary className="hint cursor-pointer rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            Start from an example
          </summary>
          <ul className="mt-2 flex flex-wrap gap-1">
            {EXAMPLES.map((chart) => (
              <li key={chart.title}>
                <button
                  type="button"
                  onClick={() => {
                    newChart(chart);
                    onDone();
                  }}
                  className="btn btn-xs"
                >
                  {chart.title}
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
      {!room && (
        <p role="status" className="hint">
          My Charts holds {MAX_CHARTS} charts. Delete one to make room for a new
          one.
        </p>
      )}
      <div className="flex flex-col gap-2 border-t border-base-300 pt-3">
        <p className="hint">
          Kept in this browser only. Back them up to keep them safe, or to move
          them to another browser.{" "}
          <span className={remind ? "text-warning-content" : ""}>
            {backedUpAt === null
              ? "Not backed up yet."
              : `Last backed up ${edited(backedUpAt, now)}.`}
          </span>
        </p>
        <div className="join w-full">
          <button
            type="button"
            onClick={exportAll}
            className="btn btn-sm join-item flex-1"
            title="Download every chart as one backup file"
          >
            Back up all
          </button>
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            aria-busy={restore.status === "reading"}
            className="btn btn-sm join-item flex-1"
            title="Add the charts from a backup file; nothing here is replaced"
          >
            Restore…
          </button>
        </div>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        aria-label="Restore a My Charts backup"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          // Cleared, so choosing the same file again still fires
          e.target.value = "";
          if (file) onFile(file);
        }}
      />
      {message && (
        <div
          role={restore.status === "failed" ? "alert" : "status"}
          className={`text-xs flex items-start gap-2 ${restore.status === "failed" ? "text-error" : "text-pencil"}`}
        >
          <span className="flex-1">{message}</span>
          {restore.status !== "reading" && (
            <button
              type="button"
              onClick={() => dispatch({ type: "DISMISS" })}
              className="underline cursor-pointer"
            >
              OK
            </button>
          )}
        </div>
      )}
    </div>
  );
}
