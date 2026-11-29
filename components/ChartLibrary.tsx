"use client";

import { useReducer, useRef, useState } from "react";
import { downloadFile } from "@/lib/export";
import {
  MAX_CHARTS,
  deleteChart,
  duplicateChart,
  hasRoom,
  backupJson,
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
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Every chart kept in this browser (lib/library.ts), newest first */
export default function ChartLibrary() {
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
  const room = hasRoom(charts);
  const sorted = [...charts].sort((a, b) => b.updatedAt - a.updatedAt);

  return (
    <div
      className="flex flex-col gap-2"
      data-machine="restore"
      data-state={restore.status}
    >
      <h2 className="text-sm font-bold">My Charts</h2>
      <p className="text-xs text-base-content/60">
        Kept in this browser only. Back them up to keep them safe, or to move
        them to another browser.
      </p>
      <ul className="flex flex-col gap-1 max-h-72 overflow-y-auto">
        {sorted.map(({ id, chart, updatedAt }) => {
          const name = chart.title.trim() || "Untitled chart";
          const open = id === current;
          return (
            <li
              key={id}
              className={`flex items-center gap-1 rounded px-1 ${open ? "bg-base-200" : ""}`}
            >
              <button
                type="button"
                onClick={() => openChart(id)}
                aria-current={open ? "true" : undefined}
                title={open ? "Open now" : `Open "${name}"`}
                className="flex-1 min-w-0 text-left py-1"
              >
                <span
                  className={`block truncate text-sm ${open ? "font-bold" : ""}`}
                >
                  {name}
                </span>
                <span className="block text-xs text-base-content/60">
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
                    className="btn btn-xs btn-warning"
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
                    className="btn btn-xs btn-ghost"
                  >
                    ⧉
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirming(id)}
                    aria-label={`Delete "${name}"`}
                    title="Delete"
                    className="btn btn-xs btn-ghost text-error"
                  >
                    ×
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ul>
      {!room && (
        <p role="status" className="text-xs text-base-content/70">
          My Charts holds {MAX_CHARTS} charts. Delete one to make room for a new
          one.
        </p>
      )}
      <button
        type="button"
        onClick={() => newChart()}
        disabled={!room}
        className="btn btn-sm btn-outline"
      >
        + New Chart
      </button>
      <div className="join w-full">
        <button
          type="button"
          onClick={exportAll}
          className="btn btn-sm btn-outline join-item flex-1"
          title="Download every chart as one backup file"
        >
          Back Up All
        </button>
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          aria-busy={restore.status === "reading"}
          className="btn btn-sm btn-outline join-item flex-1"
          title="Add the charts from a backup file; nothing here is replaced"
        >
          Restore…
        </button>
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
          className={`text-xs flex items-start gap-2 ${restore.status === "failed" ? "text-error" : "text-base-content/70"}`}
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
