import type { ExportFormat } from "../export";

/**
 * Exporting the chart as a file, or copying it as an image.
 *
 *   idle ─START→ exporting ─DONE (a file)→ idle
 *                          ├DONE (a copy)→ copied ─DISMISS→ idle
 *                          └FAILED→ failed ────────DISMISS→ idle
 *
 * A file shows up in the browser's downloads, but nothing shows a copy, so
 * that's said. START is ignored while an export runs, so a double click
 * makes one file; from `copied` or `failed` it starts the next.
 */
export type ExportState =
  | { status: "idle" }
  | { status: "exporting"; format: ExportFormat }
  | { status: "copied" }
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
      if (state.status !== "exporting") return state;
      return state.format === "clipboard" ? { status: "copied" } : exportIdle;
    case "FAILED":
      return state.status === "exporting"
        ? { status: "failed", format: state.format, message: event.message }
        : state;
    case "DISMISS":
      return state.status === "failed" || state.status === "copied"
        ? exportIdle
        : state;
  }
}
