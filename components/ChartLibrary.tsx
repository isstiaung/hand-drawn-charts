"use client";

import { useState } from "react";
import {
  MAX_CHARTS,
  deleteChart,
  duplicateChart,
  hasRoom,
  newChart,
  openChart,
  useLibrary,
} from "@/lib/library";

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

/** Every chart kept in this browser (lib/library.ts), newest first */
export default function ChartLibrary() {
  const charts = useLibrary((s) => s.charts);
  const current = useLibrary((s) => s.current);
  // Delete asks once: the id waiting for "Yes", if any
  const [confirming, setConfirming] = useState<string | null>(null);
  const now = Date.now();
  const room = hasRoom(charts);
  const sorted = [...charts].sort((a, b) => b.updatedAt - a.updatedAt);

  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-sm font-bold">My Charts</h2>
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
    </div>
  );
}
