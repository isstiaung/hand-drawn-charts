/**
 * Opening a chart from a share link (#chart=...).
 *
 *   idle ─OPEN→ opening ─OPENED→ opened ─┐
 *                       └BROKEN→ broken ─┴DISMISS→ idle
 *
 * OPEN is accepted from any state: a newer link replaces one still opening.
 */
export type SharedLinkState =
  | { status: "idle" }
  | { status: "opening" }
  | { status: "opened" }
  | { status: "broken" };

export type SharedLinkEvent =
  | { type: "OPEN" }
  | { type: "OPENED" }
  | { type: "BROKEN" }
  | { type: "DISMISS" };

export const sharedLinkIdle: SharedLinkState = { status: "idle" };

export function sharedLinkTransition(
  state: SharedLinkState,
  event: SharedLinkEvent
): SharedLinkState {
  switch (event.type) {
    case "OPEN":
      return { status: "opening" };
    case "OPENED":
      return state.status === "opening" ? { status: "opened" } : state;
    case "BROKEN":
      return state.status === "opening" ? { status: "broken" } : state;
    case "DISMISS":
      return state.status === "opening" ? state : sharedLinkIdle;
  }
}
