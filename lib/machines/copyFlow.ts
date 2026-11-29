/**
 * Copying something to the clipboard (a share link, a blog figure).
 *
 *   idle ─START→ preparing ─COPIED→ copied ─┐
 *                          ├MANUAL→ manual ─┼RESET→ idle
 *                          └FAILED→ failed ─┘
 *
 * `manual` is when the browser refused the clipboard and the text was shown
 * for the user to copy themselves: the UI must not claim it was copied.
 * START is ignored while preparing, so a double click copies once.
 */
export type CopyState<T> =
  | { status: "idle" }
  | { status: "preparing" }
  | { status: "copied"; result: T }
  | { status: "manual"; result: T }
  | { status: "failed"; message: string };

export type CopyEvent<T> =
  | { type: "START" }
  | { type: "COPIED"; result: T }
  | { type: "MANUAL"; result: T }
  | { type: "FAILED"; message: string }
  | { type: "RESET" };

export function copyTransition<T>(
  state: CopyState<T>,
  event: CopyEvent<T>
): CopyState<T> {
  switch (event.type) {
    case "START":
      return state.status === "preparing" ? state : { status: "preparing" };
    case "COPIED":
    case "MANUAL":
      return state.status === "preparing"
        ? {
            status: event.type === "COPIED" ? "copied" : "manual",
            result: event.result,
          }
        : state;
    case "FAILED":
      return state.status === "preparing"
        ? { status: "failed", message: event.message }
        : state;
    case "RESET":
      return { status: "idle" };
  }
}
