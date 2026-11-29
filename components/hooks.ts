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
import {
  BACKED_UP_STORAGE_KEY,
  LIBRARY_STORAGE_KEY,
  openChart,
  openSharedChart,
  saveOpenChart,
  syncBackedUp,
  syncFromStorage,
  useLibrary,
} from "@/lib/library";
import { defaultSnapshot, redo, undo, useChartStore } from "@/lib/store";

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
 * Keeps the open chart's entry in My Charts (lib/library.ts) in step with
 * the editor: a moment after edits pause, and before the page goes away.
 */
export function useLibraryAutosave() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = useChartStore.subscribe(() => {
      clearTimeout(timer);
      timer = setTimeout(saveOpenChart, 300);
    });
    const flush = () => {
      clearTimeout(timer);
      saveOpenChart();
    };
    // Another tab changed the list: show its charts too
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === LIBRARY_STORAGE_KEY) syncFromStorage();
      if (e.key === null || e.key === BACKED_UP_STORAGE_KEY) syncBackedUp();
    };
    window.addEventListener("pagehide", flush);
    window.addEventListener("storage", onStorage);
    return () => {
      flush();
      unsubscribe();
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
}

/**
 * Opens a chart from a share link (#chart=...) on load or when the hash
 * changes (lib/machines/sharedLink.ts). The shared chart is filed in My
 * Charts as a new chart and opened, so the chart that was open is kept as
 * it was; a link that finishes decoding after a newer one started is
 * dropped. `restore` opens the chart that was open before.
 */
export function useSharedChartLink() {
  const [state, dispatch] = useReducer(sharedLinkTransition, sharedLinkIdle);
  const latest = useRef(0);
  const previous = useRef<string | null>(null);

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
        // Already open (the same link again): keep the chart to go back to
        const before = openSharedChart(snapshot);
        if (before !== null) previous.current = before;
      }
      dispatch({ type: snapshot ? "OPENED" : "BROKEN" });
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);

  const dismiss = useCallback(() => dispatch({ type: "DISMISS" }), []);
  const restore = useCallback(() => {
    // The shared chart stays in My Charts, one click away
    const id = previous.current;
    if (id && useLibrary.getState().charts.some((c) => c.id === id)) {
      openChart(id);
    }
    dispatch({ type: "DISMISS" });
  }, []);
  return [state, dismiss, restore] as const;
}
