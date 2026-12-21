/**
 * Importing data from a file, a drop, or pasted cells.
 *
 *   idle ─START→ reading ─LOADED→ imported
 *                        └FAILED→ failed
 *
 * START is accepted from any state: the newest import wins. Each import
 * carries an id, and LOADED/FAILED for an older one are ignored, so a slow
 * file can't overwrite cells pasted after it.
 */
export type ImportState =
  | { status: "idle" }
  | { status: "reading"; id: number; source: string }
  | {
      status: "imported";
      source: string;
      rows: number;
      series: number;
      /** What the reader decided or left out (lib/csv.ts), a sentence each */
      remarks: string[];
    }
  | { status: "failed"; source: string; message: string };

export type ImportEvent =
  | { type: "START"; id: number; source: string }
  | {
      type: "LOADED";
      id: number;
      rows: number;
      series: number;
      remarks: string[];
    }
  | { type: "FAILED"; id: number; message: string };

export const importIdle: ImportState = { status: "idle" };

export function importTransition(
  state: ImportState,
  event: ImportEvent
): ImportState {
  if (event.type === "START") {
    return { status: "reading", id: event.id, source: event.source };
  }
  if (state.status !== "reading" || state.id !== event.id) return state;
  return event.type === "LOADED"
    ? {
        status: "imported",
        source: state.source,
        rows: event.rows,
        series: event.series,
        remarks: event.remarks,
      }
    : { status: "failed", source: state.source, message: event.message };
}

/** What the import area says about its state, if anything. */
export function importMessage(state: ImportState): string | null {
  switch (state.status) {
    case "idle":
      return null;
    case "reading":
      return `Reading ${state.source}…`;
    case "imported":
      return [
        `Imported ${state.rows} row${state.rows === 1 ? "" : "s"} × ${
          state.series
        } series from ${state.source}.`,
        ...state.remarks,
      ].join(" ");
    case "failed":
      return state.message;
  }
}
