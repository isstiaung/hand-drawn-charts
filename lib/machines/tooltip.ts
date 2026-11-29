import type { TooltipData } from "../types";

/**
 * The chart's row tooltip, and what put it there.
 *
 *   hidden ─POINTER/FOCUS→ shown{via}
 *   shown{pointer}  ─LEAVE→ hidden   (a mouse or pen moved off the row)
 *   shown{touch}    stays up when the finger lifts, until DISMISS
 *   shown{keyboard} ─BLUR→ hidden    (focus moved off the row)
 *   any ─DISMISS→ hidden              (Escape, a tap elsewhere, a redraw)
 *
 * `via` decides what may hide it: a mouse leaving another row doesn't hide
 * the tooltip the keyboard opened, and focus moving doesn't hide one under
 * the pointer.
 */
export type TooltipVia = "pointer" | "touch" | "keyboard";

export type TooltipState =
  { status: "hidden" } | { status: "shown"; via: TooltipVia; tip: TooltipData };

export type TooltipEvent =
  | { type: "POINTER"; pointerType: string; tip: TooltipData }
  | { type: "LEAVE"; pointerType: string }
  | { type: "FOCUS"; tip: TooltipData }
  | { type: "BLUR" }
  | { type: "DISMISS" };

export const tooltipHidden: TooltipState = { status: "hidden" };

export function tooltipTransition(
  state: TooltipState,
  event: TooltipEvent
): TooltipState {
  switch (event.type) {
    case "POINTER":
      return {
        status: "shown",
        via: event.pointerType === "touch" ? "touch" : "pointer",
        tip: event.tip,
      };
    case "LEAVE":
      return state.status === "shown" &&
        state.via === "pointer" &&
        event.pointerType !== "touch"
        ? tooltipHidden
        : state;
    case "FOCUS":
      return { status: "shown", via: "keyboard", tip: event.tip };
    case "BLUR":
      return state.status === "shown" && state.via === "keyboard"
        ? tooltipHidden
        : state;
    case "DISMISS":
      return state.status === "hidden" ? state : tooltipHidden;
  }
}
