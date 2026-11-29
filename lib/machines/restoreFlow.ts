/**
 * Restoring My Charts from a backup file.
 *
 *   idle ─START→ reading ─RESTORED→ restored ─DISMISS→ idle
 *                        └FAILED→ failed ────DISMISS→ idle
 *
 * START is accepted from any state: the newest file wins. Each restore
 * carries an id, and a result for an older one is ignored.
 */
export type RestoreState =
  | { status: "idle" }
  | { status: "reading"; id: number; file: string }
  | { status: "restored"; file: string; added: number; already: number }
  | { status: "failed"; file: string; message: string };

export type RestoreEvent =
  | { type: "START"; id: number; file: string }
  | { type: "RESTORED"; id: number; added: number; already: number }
  | { type: "FAILED"; id: number; message: string }
  | { type: "DISMISS" };

export const restoreIdle: RestoreState = { status: "idle" };

export function restoreTransition(
  state: RestoreState,
  event: RestoreEvent
): RestoreState {
  switch (event.type) {
    case "START":
      return { status: "reading", id: event.id, file: event.file };
    case "DISMISS":
      return state.status === "reading" ? state : restoreIdle;
    default:
      if (state.status !== "reading" || state.id !== event.id) return state;
      return event.type === "RESTORED"
        ? {
            status: "restored",
            file: state.file,
            added: event.added,
            already: event.already,
          }
        : { status: "failed", file: state.file, message: event.message };
  }
}

const charts = (n: number) => `${n} chart${n === 1 ? "" : "s"}`;

/** What My Charts says about a restore, if anything */
export function restoreMessage(state: RestoreState): string | null {
  switch (state.status) {
    case "idle":
      return null;
    case "reading":
      return `Reading ${state.file}…`;
    case "restored": {
      const { added, already, file } = state;
      if (added === 0) {
        if (already === 0) return `${file} has no charts in it.`;
        return already === 1
          ? `The chart in ${file} is already here.`
          : `All ${charts(already)} in ${file} are already here.`;
      }
      const here =
        already === 0
          ? ""
          : ` ${charts(already)} ${already === 1 ? "was" : "were"} already here.`;
      return `Restored ${charts(added)} from ${file}.${here}`;
    }
    case "failed":
      return state.message;
  }
}
