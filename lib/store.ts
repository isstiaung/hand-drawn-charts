import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { temporal } from "zundo";
import { MAX_NOTES } from "./chart/def";
import { groupEdit, type EditGroup } from "./machines/editGroups";
import { rowOrder } from "./rowOrder";
import {
  LIMITS,
  clampText,
  clampValue,
  makeRow,
  pickSnapshot,
  sanitizeSnapshot,
} from "./snapshot";
import { chartStorage } from "./storage";
import type { ChartColor, ChartSnapshot, ChartStore } from "./types";

export const defaultSnapshot: ChartSnapshot = {
  title: "Title",
  xLabel: "X Axis Label",
  yLabel: "Y Axis Label",
  seriesNames: ["Plan", "Reality"],
  rows: [
    { label: "Alan", values: [10, 20] },
    { label: "Chris", values: [20, 30] },
    { label: "Sai", values: [30, 40] },
    { label: "Test", values: [40, 80] },
  ],
  chartType: "grouped-bar",
  horizontal: false,
  cumulative: false,
  target: null,
  logScale: false,
  notes: [],
  roughness: 1.5,
  fillStyle: "hachure",
  font: "shantell-sans",
  seed: 42,
  seriesColors: [null, null],
  unit: "",
  unitBefore: null,
  unitTicks: null,
  min: null,
  max: null,
};

/** Bump when the saved shape changes; `merge` below must accept older saves. */
const STORAGE_VERSION = 1;

const HISTORY_LIMIT = 100;
/** Edits to the same field closer together than this share one undo step */
const EDIT_MERGE_WINDOW_MS = 1000;

function randomSeed() {
  return Math.floor(Math.random() * 2 ** 31) + 1;
}

/**
 * Names an in-place edit (typing in one cell, dragging the roughness slider)
 * so a burst of them collapses into a single undo step. Returns null for
 * structural or discrete changes, which always get a step of their own.
 */
export function editSignature(
  past: ChartSnapshot,
  current: ChartSnapshot
): string | null {
  const changed = (Object.keys(current) as (keyof ChartSnapshot)[]).filter(
    (key) => past[key] !== current[key]
  );
  if (changed.length !== 1) return null;

  switch (changed[0]) {
    case "title":
    case "xLabel":
    case "yLabel":
    case "roughness":
    case "unit":
    case "min":
    case "max":
      return changed[0];
    case "target":
      // Typing a target's value or label, a keystroke at a time; adding,
      // removing or reshaping one stands alone
      // (adding one by typing its first digit groups with the rest)
      return current.target &&
        (!past.target || past.target.as === current.target.as)
        ? "target"
        : null;
    case "notes": {
      // Typing one note's text; adding, removing or moving one stands alone
      if (past.notes.length !== current.notes.length) return null;
      const i = current.notes.findIndex(
        (note, idx) => note !== past.notes[idx]
      );
      const [before, after] = [past.notes[i], current.notes[i]];
      return before &&
        after &&
        before.row === after.row &&
        before.series === after.series
        ? `note:${i}`
        : null;
    }
    case "seriesNames": {
      if (past.seriesNames.length !== current.seriesNames.length) return null;
      const i = current.seriesNames.findIndex(
        (name, idx) => name !== past.seriesNames[idx]
      );
      return `series:${i}`;
    }
    case "rows": {
      if (past.rows.length !== current.rows.length) return null;
      const i = current.rows.findIndex((row, idx) => row !== past.rows[idx]);
      if (i < 0) return null;
      const before = past.rows[i];
      const after = current.rows[i];
      if (before.label !== after.label) return `label:${i}`;
      // Picking a colour stands alone
      if (before.color !== after.color) return null;
      if (before.values.length !== after.values.length) return null;
      const j = after.values.findIndex((v, idx) => v !== before.values[idx]);
      return `cell:${i}:${j}`;
    }
    default:
      return null;
  }
}

let editGroup: EditGroup = null;
/** Set while an action replaces the chart wholesale, so it never merges */
let replacingChart = false;

export const useChartStore = create<ChartStore>()(
  persist(
    temporal(
      (set, get) => {
        const replaceChart = (snapshot: Partial<ChartSnapshot>) => {
          replacingChart = true;
          try {
            set(snapshot);
          } finally {
            replacingChart = false;
          }
        };

        // Puts the rows in a new order (the old indexes, in their new
        // places), their notes following them. Never merged with an edit
        const reorder = (order: number[]) => {
          if (order.every((from, to) => from === to)) return;
          const { rows, notes } = get();
          const place = new Map(order.map((from, to) => [from, to]));
          replaceChart({
            rows: order.map((from) => rows[from]),
            notes: notes.map((note) => ({
              ...note,
              row: place.get(note.row) ?? note.row,
            })),
          });
        };

        return {
          ...defaultSnapshot,
          libraryId: null,

          // Text and sizes stop at LIMITS, where a reload would cut them
          setTitle: (title) => set({ title: clampText(title) }),
          setXLabel: (xLabel) => set({ xLabel: clampText(xLabel) }),
          setYLabel: (yLabel) => set({ yLabel: clampText(yLabel) }),
          setChartType: (chartType) => set({ chartType }),
          setHorizontal: (horizontal) => set({ horizontal }),
          setCumulative: (cumulative) => set({ cumulative }),
          // Clamped like a cell, so the axis can always reach it
          setTarget: (target) =>
            set({
              target: target && {
                ...target,
                value: clampValue(target.value),
                label: clampText(target.label),
              },
            }),
          setLogScale: (logScale) => set({ logScale }),
          addNote: () =>
            set((state) =>
              // The renderer draws at most MAX_NOTES
              state.notes.length >= MAX_NOTES
                ? {}
                : {
                    notes: [
                      ...state.notes,
                      { row: 0, series: 0, text: "Look here" },
                    ],
                  }
            ),
          updateNote: (index, change) =>
            set((state) => ({
              notes: state.notes.map((note, i) =>
                i === index
                  ? {
                      ...note,
                      ...change,
                      text: clampText(change.text ?? note.text),
                    }
                  : note
              ),
            })),
          deleteNote: (index) =>
            set((state) => ({
              notes: state.notes.filter((_, i) => i !== index),
            })),
          setRoughness: (roughness) => set({ roughness }),
          setFillStyle: (fillStyle) => set({ fillStyle }),
          setFont: (font) => set({ font }),
          regenerateSeed: () => set({ seed: randomSeed() }),
          setUnit: (unit) => set({ unit: unit.slice(0, LIMITS.unitLength) }),
          setUnitBefore: (unitBefore) => set({ unitBefore }),
          setUnitTicks: (unitTicks) => set({ unitTicks }),
          setAxisEnd: (end, value) =>
            set({ [end]: value === null ? null : clampValue(value) }),

          setColor: ({ kind, index }, color) =>
            set((state) =>
              kind === "series"
                ? {
                    seriesColors: state.seriesColors.map((c, i) =>
                      i === index ? color : c
                    ),
                  }
                : {
                    rows: state.rows.map((row, i) =>
                      i === index
                        ? makeRow(row.label, row.values, row.track, color)
                        : row
                    ),
                  }
            ),

          highlight: ({ kind, index }) =>
            set((state) => {
              // The one picked out keeps its colour, unless it was grey
              const pick = (color: ChartColor | null | undefined, i: number) =>
                i !== index ? "muted" : color === "muted" ? null : color;
              return kind === "series"
                ? {
                    seriesColors: state.seriesColors.map(
                      (color, i) => pick(color, i) ?? null
                    ),
                  }
                : {
                    rows: state.rows.map((row, i) =>
                      makeRow(
                        row.label,
                        row.values,
                        row.track,
                        pick(row.color, i)
                      )
                    ),
                  };
            }),

          resetColors: () =>
            set((state) => ({
              seriesColors: state.seriesNames.map(() => null),
              rows: state.rows.map((row) =>
                row.color === undefined
                  ? row
                  : makeRow(row.label, row.values, row.track)
              ),
            })),

          setSeriesName: (index, name) =>
            set((state) => {
              const seriesNames = [...state.seriesNames];
              seriesNames[index] = clampText(name);
              return { seriesNames };
            }),

          setRowTrack: (rowIndex, track) =>
            set((state) => ({
              // Blank means no track: the field goes, so other charts never see it
              rows: state.rows.map((row, i) =>
                i === rowIndex
                  ? makeRow(row.label, row.values, clampText(track), row.color)
                  : row
              ),
            })),

          setRowLabel: (rowIndex, label) =>
            set((state) => {
              const rows = state.rows.map((row, i) =>
                i === rowIndex ? { ...row, label: clampText(label) } : row
              );
              return { rows };
            }),

          setCellValue: (rowIndex, colIndex, value) =>
            set((state) => {
              const rows = state.rows.map((row, i) => {
                if (i !== rowIndex) return row;
                const values = [...row.values];
                values[colIndex] = value === null ? null : clampValue(value);
                return { ...row, values };
              });
              return { rows };
            }),

          addRow: () =>
            set((state) =>
              state.rows.length >= LIMITS.rows
                ? {}
                : {
                    rows: [
                      ...state.rows,
                      {
                        label: `Row ${state.rows.length + 1}`,
                        values: new Array(state.seriesNames.length).fill(0),
                      },
                    ],
                  }
            ),

          deleteRow: (index) =>
            set((state) => ({
              rows: state.rows.filter((_, i) => i !== index),
              // A note on the row goes with it; later rows' notes follow them
              notes: state.notes
                .filter((note) => note.row !== index)
                .map((note) =>
                  note.row > index ? { ...note, row: note.row - 1 } : note
                ),
            })),

          moveRow: (from, to) => {
            const order = get().rows.map((_, i) => i);
            if (!(from in order) || !(to in order)) return;
            order.splice(to, 0, ...order.splice(from, 1));
            reorder(order);
          },

          sortRows: (by, descending) =>
            reorder(rowOrder(get().rows, by, descending)),

          addSeries: () =>
            set((state) =>
              state.seriesNames.length >= LIMITS.series
                ? {}
                : {
                    seriesNames: [
                      ...state.seriesNames,
                      `Series ${state.seriesNames.length + 1}`,
                    ],
                    seriesColors: [...state.seriesColors, null],
                    rows: state.rows.map((row) => ({
                      ...row,
                      values: [...row.values, 0],
                    })),
                  }
            ),

          deleteSeries: (index) =>
            set((state) => ({
              seriesNames: state.seriesNames.filter((_, i) => i !== index),
              seriesColors: state.seriesColors.filter((_, i) => i !== index),
              rows: state.rows.map((row) => ({
                ...row,
                values: row.values.filter((_, i) => i !== index),
              })),
              notes: state.notes
                .filter((note) => note.series !== index)
                .map((note) =>
                  note.series > index
                    ? { ...note, series: note.series - 1 }
                    : note
                ),
            })),

          importCsvData: (labels, seriesNames, data) => {
            const old = get();
            replaceChart({
              // New data: notes about the old rows wouldn't fit it, but a
              // series of the same name keeps its colour
              notes: [],
              seriesNames,
              seriesColors: seriesNames.map(
                (name) =>
                  old.seriesColors[old.seriesNames.indexOf(name)] ?? null
              ),
              rows: labels.map((label, i) => ({
                label,
                values: seriesNames.map((_, s) => data[i]?.[s] ?? null),
              })),
            });
          },

          loadSnapshot: (snapshot) => replaceChart(snapshot),

          resetToDefaults: () => replaceChart(defaultSnapshot),
        };
      },
      {
        partialize: (state: ChartStore) => pickSnapshot(state),
        limit: HISTORY_LIMIT,
        handleSet: (handleSet) => (pastState, replace, currentState, delta) => {
          // A write that changes nothing (tabbing through an empty field) is
          // no step to undo, and mustn't throw away what redo would bring back
          const past = pastState as unknown as Record<string, unknown>;
          const now = currentState as unknown as Record<string, unknown>;
          if (Object.keys(now).every((key) => past[key] === now[key])) return;
          const signature = replacingChart
            ? null
            : editSignature(pastState as ChartSnapshot, currentState);
          const next = groupEdit(
            editGroup,
            signature,
            Date.now(),
            EDIT_MERGE_WINDOW_MS
          );
          editGroup = next.group;
          // zundo types handleSet as setState, but calls it with all four args
          if (next.record) {
            (handleSet as (...args: unknown[]) => void)(
              pastState,
              replace,
              currentState,
              delta
            );
          }
        },
      }
    ),
    {
      name: "hand-drawn-charts-storage",
      version: STORAGE_VERSION,
      skipHydration: true,
      storage: createJSONStorage(chartStorage),
      partialize: (state) => ({
        ...pickSnapshot(state),
        libraryId: state.libraryId,
      }),
      // Unversioned (v0) saves hold the same fields; merge validates any version
      migrate: (persisted) => persisted as ChartSnapshot,
      merge: (persisted, current) => {
        const saved = sanitizeSnapshot(persisted, defaultSnapshot);
        const id = (persisted as { libraryId?: unknown } | null)?.libraryId;
        return saved
          ? {
              ...current,
              ...saved,
              libraryId: typeof id === "string" ? id : null,
            }
          : current;
      },
    }
  )
);

export function undo() {
  editGroup = null;
  useChartStore.temporal.getState().undo();
}

export function redo() {
  editGroup = null;
  useChartStore.temporal.getState().redo();
}

export function clearHistory() {
  editGroup = null;
  useChartStore.temporal.getState().clear();
}

/** Loads the saved chart from LocalStorage; history starts after it. */
export async function hydrateChartStore() {
  await useChartStore.persist.rehydrate();
  clearHistory();
}
