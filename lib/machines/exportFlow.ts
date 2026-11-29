import type { ExportFormat } from "../export";

/**
 * Exporting the chart as a file.
 *
 *   idle ─START→ exporting ─DONE→ idle
 *     ↑                    └FAILED→ failed ─DISMISS→ idle
 *     └──────────── START ──────────┘
 *
 * START is ignored while an export runs, so a double click makes one file.
 */
export type ExportState =
  | { status: "idle" }
  | { status: "exporting"; format: ExportFormat }
  | { status: "failed"; format: ExportFormat; message: string };

export type ExportEvent =
  | { type: "START"; format: ExportFormat }
  | { type: "DONE" }
  | { type: "FAILED"; message: string }
  | { type: "DISMISS" };

export const exportIdle: ExportState = { status: "idle" };

export function exportTransition(
  state: ExportState,
  event: ExportEvent
): ExportState {
  switch (event.type) {
    case "START":
      return state.status === "exporting"
        ? state
        : { status: "exporting", format: event.format };
    case "DONE":
      return state.status === "exporting" ? exportIdle : state;
    case "FAILED":
      return state.status === "exporting"
        ? { status: "failed", format: state.format, message: event.message }
        : state;
    case "DISMISS":
      return state.status === "failed" ? exportIdle : state;
  }
}
