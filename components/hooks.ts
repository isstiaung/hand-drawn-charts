"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";
import {
  copyTransition,
  type CopyEvent,
  type CopyState,
} from "@/lib/machines/copyFlow";
import {
  sharedLinkIdle,
  sharedLinkTransition,
} from "@/lib/machines/sharedLink";
import { decodeChart, readSharedChartParam } from "@/lib/share";
import { pickSnapshot } from "@/lib/snapshot";
import { defaultSnapshot, redo, undo, useChartStore } from "@/lib/store";
import type { ChartSnapshot } from "@/lib/types";

const NON_TEXT_INPUTS = ["range", "checkbox", "radio", "button", "file"];

/** Fields with their own native undo, which shortcuts must not hijack */
export function isTextField(el: EventTarget | null): boolean {
  if (el instanceof HTMLTextAreaElement) return true;
  if (el instanceof HTMLInputElement) return !NON_TEXT_INPUTS.includes(el.type);
  return el instanceof HTMLElement && el.isContentEditable;
}

/** Cmd/Ctrl+Z undoes, Shift+Cmd/Ctrl+Z or Ctrl+Y redoes. */
export function useUndoShortcuts() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || isTextField(e.target)) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (key === "y" && !e.shiftKey) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}

/**
 * Calls `fn` `ms` after `state` is set; a new state restarts the wait and
 * null cancels it. Machines use it for "go back to idle after a while".
 */
export function useAfter(state: object | null, ms: number, fn: () => void) {
  useEffect(() => {
    if (!state) return;
    const timer = setTimeout(fn, ms);
    return () => clearTimeout(timer);
  }, [state, ms, fn]);
}

interface CopyFlowOptions<T> {
  /** Builds the text to copy, and what the UI should say about it */
  prepare: () => Promise<{ text: string; result: T }>;
  /** Shown above the text when the browser refuses the clipboard */
  promptLabel: string;
  failMessage: string;
  /** Back to idle this long after finishing; omit to stay until reset */
  resetAfterMs?: number;
}

/**
 * Runs the copy flow (lib/machines/copyFlow.ts): a click dispatches START,
 * and the copy itself runs as the effect of entering `preparing`, so a
 * second click while it runs is ignored by the machine and copies nothing.
 */
export function useCopyFlow<T>({
  prepare,
  promptLabel,
  failMessage,
  resetAfterMs,
}: CopyFlowOptions<T>) {
  const [state, dispatch] = useReducer(
    copyTransition as (s: CopyState<T>, e: CopyEvent<T>) => CopyState<T>,
    { status: "idle" }
  );

  useEffect(() => {
    if (state.status !== "preparing") return;
    (async () => {
      let prepared: { text: string; result: T };
      try {
        prepared = await prepare();
      } catch (err) {
        console.error(failMessage, err);
        dispatch({ type: "FAILED", message: failMessage });
        return;
      }
      try {
        await navigator.clipboard.writeText(prepared.text);
        dispatch({ type: "COPIED", result: prepared.result });
      } catch {
        // Clipboard access denied (e.g. insecure context); let the user copy it
        window.prompt(promptLabel, prepared.text);
        dispatch({ type: "MANUAL", result: prepared.result });
      }
    })();
  }, [state, prepare, promptLabel, failMessage]);

  const reset = useCallback(() => dispatch({ type: "RESET" }), []);
  const done = state.status !== "idle" && state.status !== "preparing";
  useAfter(
    resetAfterMs !== undefined && done ? state : null,
    resetAfterMs ?? 0,
    reset
  );

  const start = useCallback(() => dispatch({ type: "START" }), []);
  return { state, start, reset };
}

/**
 * Opens a chart from a share link (#chart=...) on load or when the hash
 * changes (lib/machines/sharedLink.ts). Loading is a regular, undoable edit;
 * a link that finishes decoding after a newer one started is dropped.
 * `restore` brings back the chart the link replaced, however much was
 * edited since (undo would only step back one edit).
 */
export function useSharedChartLink() {
  const loadSnapshot = useChartStore((s) => s.loadSnapshot);
  const [state, dispatch] = useReducer(sharedLinkTransition, sharedLinkIdle);
  const latest = useRef(0);
  const replaced = useRef<ChartSnapshot | null>(null);

  useEffect(() => {
    const open = async () => {
      const encoded = readSharedChartParam(window.location.hash);
      if (encoded === null) return;
      // Drop the hash so a reload doesn't replace later edits with the link
      history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search
      );
      const id = ++latest.current;
      dispatch({ type: "OPEN" });
      const snapshot = await decodeChart(encoded, defaultSnapshot);
      if (id !== latest.current) return;
      if (snapshot) {
        replaced.current = pickSnapshot(useChartStore.getState());
        loadSnapshot(snapshot);
      }
      dispatch({ type: snapshot ? "OPENED" : "BROKEN" });
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, [loadSnapshot]);

  const dismiss = useCallback(() => dispatch({ type: "DISMISS" }), []);
  const restore = useCallback(() => {
    // Itself an undoable edit, so the shared chart is one undo away
    if (replaced.current) loadSnapshot(replaced.current);
    dispatch({ type: "DISMISS" });
  }, [loadSnapshot]);
  return [state, dismiss, restore] as const;
}
