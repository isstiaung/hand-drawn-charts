"use client";

import { MAX_NOTES } from "@/lib/chart/def";
import { LIMITS } from "@/lib/snapshot";
import { useChartStore } from "@/lib/store";
import { isPartChart } from "@/lib/types";
import DebouncedInput from "./DebouncedInput";

/**
 * Hand-written notes on the chart, each with an arrow to one row's value
 * (lib/chart/notes.ts places them clear of the marks).
 */
export default function NotesEditor() {
  const notes = useChartStore((s) => s.notes);
  const rows = useChartStore((s) => s.rows);
  const seriesNames = useChartStore((s) => s.seriesNames);
  const addNote = useChartStore((s) => s.addNote);
  const updateNote = useChartStore((s) => s.updateNote);
  const deleteNote = useChartStore((s) => s.deleteNote);
  const parts = useChartStore(
    (s) => isPartChart(s.chartType) || s.chartType === "timeline"
  );

  if (parts) {
    return (
      <section className="panel">
        <h2 className="panel-title">Notes</h2>
        <p className="hint">
          Notes point at bars and lines; this chart doesn&apos;t show them.
          Yours are kept for when you switch back.
        </p>
      </section>
    );
  }

  return (
    <section className="panel">
      <h2 className="panel-title">Notes</h2>
      {notes.length === 0 && (
        <p className="hint">
          Point at something with a hand-written note and an arrow.
        </p>
      )}
      <ul className="flex flex-col gap-2">
        {notes.map((note, i) => (
          <li
            key={i}
            className="flex flex-col gap-1 rounded-md bg-base-100 p-1.5 ring-1 ring-base-content/8"
          >
            <div className="flex gap-1">
              <select
                aria-label={`Note ${i + 1} row`}
                value={note.row}
                onChange={(e) => updateNote(i, { row: Number(e.target.value) })}
                className="select select-sm flex-1 min-w-0"
              >
                {rows.map((row, r) => (
                  <option key={r} value={r}>
                    {row.label || `Row ${r + 1}`}
                  </option>
                ))}
              </select>
              {seriesNames.length > 1 && (
                <select
                  aria-label={`Note ${i + 1} series`}
                  value={note.series}
                  onChange={(e) =>
                    updateNote(i, { series: Number(e.target.value) })
                  }
                  className="select select-sm flex-1 min-w-0"
                >
                  {seriesNames.map((name, s) => (
                    <option key={s} value={s}>
                      {name || `Series ${s + 1}`}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={() => deleteNote(i)}
                aria-label={`Delete note ${i + 1}`}
                className="btn btn-sm btn-ghost btn-square text-base-content/35 hover:text-error"
              >
                ×
              </button>
            </div>
            <DebouncedInput
              value={note.text}
              onChange={(text) => updateNote(i, { text })}
              aria-label={`Note ${i + 1} text`}
              maxLength={LIMITS.textLength}
              placeholder="What to say"
              className="input input-sm w-full"
            />
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={addNote}
        disabled={rows.length === 0 || notes.length >= MAX_NOTES}
        title={
          notes.length >= MAX_NOTES
            ? `A chart takes up to ${MAX_NOTES} notes`
            : undefined
        }
        className="btn btn-sm btn-ghost border-dashed! border-base-content/20! text-pencil hover:text-base-content"
      >
        + Add note
      </button>
    </section>
  );
}
