import { restoreIdle, restoreMessage, restoreTransition } from "./restoreFlow";
import { describe, it, expect } from "vitest";
import { copyTransition, type CopyState } from "./copyFlow";
import { groupEdit } from "./editGroups";
import { exportIdle, exportTransition } from "./exportFlow";
import { importIdle, importMessage, importTransition } from "./importFlow";
import { rowDragIdle, rowDragTransition } from "./rowDrag";
import { sharedLinkIdle, sharedLinkTransition } from "./sharedLink";
import { tooltipHidden, tooltipTransition, type TooltipState } from "./tooltip";
import type { TooltipData } from "../types";

describe("import flow", () => {
  it("reads, then reports what it imported", () => {
    let s = importTransition(importIdle, {
      type: "START",
      id: 1,
      source: "a.csv",
    });
    expect(s).toEqual({ status: "reading", id: 1, source: "a.csv" });
    expect(importMessage(s)).toBe("Reading a.csv…");
    s = importTransition(s, {
      type: "LOADED",
      id: 1,
      rows: 1,
      series: 3,
      remarks: ["1 cell was odd."],
    });
    expect(importMessage(s)).toBe(
      "Imported 1 row × 3 series from a.csv. 1 cell was odd."
    );
  });

  it("lets the newest import win", () => {
    let s = importTransition(importIdle, {
      type: "START",
      id: 1,
      source: "slow.csv",
    });
    s = importTransition(s, { type: "START", id: 2, source: "pasted cells" });
    // The slow file finishes last: ignored, the paste is what's reading
    s = importTransition(s, {
      type: "LOADED",
      id: 1,
      rows: 9,
      series: 9,
      remarks: [],
    });
    expect(s).toEqual({ status: "reading", id: 2, source: "pasted cells" });
    s = importTransition(s, {
      type: "FAILED",
      id: 2,
      message: "No data rows found",
    });
    expect(s).toMatchObject({ status: "failed", source: "pasted cells" });
    expect(importMessage(s)).toBe("No data rows found");
  });
});

describe("export flow", () => {
  it("exports one file at a time", () => {
    const s = exportTransition(exportIdle, { type: "START", format: "png" });
    expect(exportTransition(s, { type: "START", format: "svg" })).toBe(s);
    expect(exportTransition(s, { type: "DONE" })).toEqual(exportIdle);
  });

  it("reports a failure until dismissed or retried", () => {
    let s = exportTransition(exportIdle, { type: "START", format: "svg" });
    s = exportTransition(s, { type: "FAILED", message: "nope" });
    expect(s).toEqual({ status: "failed", format: "svg", message: "nope" });
    expect(exportTransition(s, { type: "DONE" })).toBe(s);
    expect(exportTransition(s, { type: "DISMISS" })).toEqual(exportIdle);
    expect(exportTransition(s, { type: "START", format: "png" })).toEqual({
      status: "exporting",
      format: "png",
    });
  });
});

describe("export flow, copying an image", () => {
  it("says it copied, since no download shows it, until dismissed", () => {
    let s = exportTransition(exportIdle, {
      type: "START",
      format: "clipboard",
    });
    s = exportTransition(s, { type: "DONE" });
    expect(s).toEqual({ status: "copied" });
    expect(exportTransition(s, { type: "DISMISS" })).toEqual(exportIdle);
    expect(exportTransition(s, { type: "START", format: "png" })).toEqual({
      status: "exporting",
      format: "png",
    });
  });
});

describe("row drag", () => {
  it("follows the pointer, and ends without saying where it moved", () => {
    let s = rowDragTransition(rowDragIdle, { type: "START", row: 3 });
    s = rowDragTransition(s, { type: "OVER", row: 1 });
    expect(s).toEqual({ status: "dragging", from: 3, to: 1 });
    // Still over the same row: nothing to redraw
    expect(rowDragTransition(s, { type: "OVER", row: 1 })).toBe(s);
    expect(rowDragTransition(s, { type: "START", row: 0 })).toBe(s);
    expect(rowDragTransition(s, { type: "END" })).toBe(rowDragIdle);
  });

  it("ignores a pointer passing by when nothing's dragged", () => {
    expect(rowDragTransition(rowDragIdle, { type: "OVER", row: 1 })).toBe(
      rowDragIdle
    );
  });
});

describe("copy flow", () => {
  const idle: CopyState<string> = { status: "idle" };

  it("copies once per click, even when clicked twice", () => {
    const s = copyTransition(idle, { type: "START" });
    expect(copyTransition(s, { type: "START" })).toBe(s);
    expect(copyTransition(s, { type: "COPIED", result: "x" })).toEqual({
      status: "copied",
      result: "x",
    });
  });

  it("tells a manual copy apart from a real one", () => {
    const s = copyTransition(copyTransition(idle, { type: "START" }), {
      type: "MANUAL",
      result: "x",
    });
    expect(s.status).toBe("manual");
  });

  it("ignores results that arrive outside a copy", () => {
    expect(copyTransition(idle, { type: "COPIED", result: "x" })).toBe(idle);
    expect(copyTransition(idle, { type: "FAILED", message: "x" })).toBe(idle);
  });
});

describe("shared link", () => {
  it("opens, then can be dismissed, but not mid-open", () => {
    const opening = sharedLinkTransition(sharedLinkIdle, { type: "OPEN" });
    expect(sharedLinkTransition(opening, { type: "DISMISS" })).toBe(opening);
    const opened = sharedLinkTransition(opening, { type: "OPENED" });
    expect(opened.status).toBe("opened");
    expect(sharedLinkTransition(opened, { type: "DISMISS" })).toEqual(
      sharedLinkIdle
    );
  });

  it("only reports results for a link it is opening", () => {
    expect(sharedLinkTransition(sharedLinkIdle, { type: "BROKEN" })).toBe(
      sharedLinkIdle
    );
  });
});

describe("tooltip", () => {
  const tip: TooltipData = { x: 1, y: 2, label: "Q1", items: [] };
  const show = (event: Parameters<typeof tooltipTransition>[1]) =>
    tooltipTransition(tooltipHidden, event);

  it("hides a mouse tooltip when the mouse leaves", () => {
    const s = show({ type: "POINTER", pointerType: "mouse", tip });
    expect(s).toMatchObject({ status: "shown", via: "pointer" });
    expect(tooltipTransition(s, { type: "LEAVE", pointerType: "mouse" })).toBe(
      tooltipHidden
    );
  });

  it("keeps a touch tooltip up after the finger lifts", () => {
    const s = show({ type: "POINTER", pointerType: "touch", tip });
    expect(tooltipTransition(s, { type: "LEAVE", pointerType: "touch" })).toBe(
      s
    );
    expect(tooltipTransition(s, { type: "BLUR" })).toBe(s);
    expect(tooltipTransition(s, { type: "DISMISS" })).toBe(tooltipHidden);
  });

  it("lets only focus moving away hide a keyboard tooltip", () => {
    const s = show({ type: "FOCUS", tip });
    expect(tooltipTransition(s, { type: "LEAVE", pointerType: "mouse" })).toBe(
      s
    );
    expect(tooltipTransition(s, { type: "BLUR" })).toBe(tooltipHidden);
  });

  it("doesn't let focus moving away hide the tooltip under the pointer", () => {
    const s = show({ type: "POINTER", pointerType: "mouse", tip });
    expect(tooltipTransition(s, { type: "BLUR" })).toBe(s);
  });

  it("dismissing a hidden tooltip changes nothing", () => {
    const hidden: TooltipState = tooltipHidden;
    expect(tooltipTransition(hidden, { type: "DISMISS" })).toBe(hidden);
  });
});

describe("edit groups", () => {
  it("merges the same in-place edit inside the window", () => {
    const first = groupEdit(null, "title", 0, 1000);
    expect(first.record).toBe(true);
    const second = groupEdit(first.group, "title", 900, 1000);
    expect(second.record).toBe(false);
    // The window runs from the last edit, so steady typing stays one step
    expect(groupEdit(second.group, "title", 1800, 1000).record).toBe(false);
  });

  it("starts a new step after a pause, or for a different field", () => {
    const first = groupEdit(null, "title", 0, 1000);
    expect(groupEdit(first.group, "title", 1000, 1000).record).toBe(true);
    expect(groupEdit(first.group, "cell:0:0", 10, 1000).record).toBe(true);
  });

  it("never merges an edit without a signature", () => {
    const first = groupEdit(null, null, 0, 1000);
    expect(first).toEqual({ group: null, record: true });
    expect(groupEdit(first.group, null, 1, 1000).record).toBe(true);
  });
});

describe("restore (a My Charts backup)", () => {
  const reading = restoreTransition(restoreIdle, {
    type: "START",
    id: 1,
    file: "my-charts.json",
  });

  it("reads, then reports what it added", () => {
    expect(reading).toEqual({
      status: "reading",
      id: 1,
      file: "my-charts.json",
    });
    const done = restoreTransition(reading, {
      type: "RESTORED",
      id: 1,
      added: 3,
      already: 1,
    });
    expect(done.status).toBe("restored");
    expect(restoreMessage(done)).toBe(
      "Restored 3 charts from my-charts.json. 1 chart was already here."
    );
  });

  it("lets the newest file win: an older result is dropped", () => {
    const newer = restoreTransition(reading, {
      type: "START",
      id: 2,
      file: "b.json",
    });
    expect(
      restoreTransition(newer, {
        type: "RESTORED",
        id: 1,
        added: 9,
        already: 0,
      })
    ).toBe(newer);
    expect(
      restoreTransition(newer, { type: "FAILED", id: 2, message: "nope" })
    ).toEqual({ status: "failed", file: "b.json", message: "nope" });
  });

  it("dismisses a result, but not a read in progress", () => {
    expect(restoreTransition(reading, { type: "DISMISS" })).toBe(reading);
    const done = restoreTransition(reading, {
      type: "RESTORED",
      id: 1,
      added: 0,
      already: 2,
    });
    expect(restoreMessage(done)).toBe(
      "All 2 charts in my-charts.json are already here."
    );
    expect(restoreTransition(done, { type: "DISMISS" })).toEqual(restoreIdle);
  });
});
