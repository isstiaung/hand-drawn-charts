/**
 * Dragging a table row to a new place by its handle.
 *
 *   idle ─START→ dragging ─OVER→ dragging (over another row)
 *                         └END→ idle
 *
 * Nothing moves until the row is let go, so a drag is one step to undo and
 * Escape (END without a move) leaves the rows as they were.
 */
export type RowDragState =
  { status: "idle" } | { status: "dragging"; from: number; to: number };

export type RowDragEvent =
  | { type: "START"; row: number }
  | { type: "OVER"; row: number }
  | { type: "END" };

export const rowDragIdle: RowDragState = { status: "idle" };

export function rowDragTransition(
  state: RowDragState,
  event: RowDragEvent
): RowDragState {
  switch (event.type) {
    case "START":
      return state.status === "idle"
        ? { status: "dragging", from: event.row, to: event.row }
        : state;
    case "OVER":
      return state.status === "dragging" && state.to !== event.row
        ? { ...state, to: event.row }
        : state;
    case "END":
      return state.status === "dragging" ? rowDragIdle : state;
  }
}
