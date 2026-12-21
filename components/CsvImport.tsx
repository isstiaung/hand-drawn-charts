"use client";

import {
  useCallback,
  useEffect,
  useId,
  useReducer,
  useRef,
  useState,
} from "react";
import { parseCsvFile, parseCsvText, type CsvParseResult } from "@/lib/csv";
import {
  importIdle,
  importMessage,
  importTransition,
} from "@/lib/machines/importFlow";
import { useChartStore } from "@/lib/store";
import { isTextField } from "./hooks";
import SortRows from "./SortRows";

const ACCEPTED_FILES =
  ".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain";

/**
 * The Data section: its heading with Import CSV and Paste, the import's
 * status, then the table (children). A CSV dropped anywhere on the
 * section imports, and cells pasted anywhere on the page outside a field.
 */
export default function CsvImport({
  children,
}: {
  children?: React.ReactNode;
}) {
  const importCsvData = useChartStore((s) => s.importCsvData);
  const [dragging, setDragging] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [state, dispatch] = useReducer(importTransition, importIdle);
  const latest = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pasteId = useId();
  const headingId = useId();
  const message = importMessage(state);

  // The newest import wins (lib/machines/importFlow.ts): a slow file that
  // finishes after newer pasted cells is dropped, not applied over them
  const importFrom = useCallback(
    async (read: () => Promise<CsvParseResult>, source: string) => {
      const id = ++latest.current;
      dispatch({ type: "START", id, source });
      try {
        const { labels, seriesNames, data, remarks } = await read();
        if (id !== latest.current) return false;
        importCsvData(labels, seriesNames, data);
        dispatch({
          type: "LOADED",
          id,
          rows: labels.length,
          series: seriesNames.length,
          remarks,
        });
        return true;
      } catch (err) {
        dispatch({
          type: "FAILED",
          id,
          message: err instanceof Error ? err.message : "Failed to read data",
        });
        return false;
      }
    },
    [importCsvData]
  );

  const importText = useCallback(
    (text: string) =>
      importFrom(async () => parseCsvText(text), "pasted cells"),
    [importFrom]
  );

  // Pasting anywhere outside a text field imports the clipboard
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (isTextField(e.target)) return;
      const text = e.clipboardData?.getData("text/plain");
      if (!text?.trim()) return;
      e.preventDefault();
      importText(text);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [importText]);

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) importFrom(() => parseCsvFile(file), file.name);
  };

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Clear the selection so picking the same file again still fires change
    e.target.value = "";
    if (file) importFrom(() => parseCsvFile(file), file.name);
  };

  return (
    <section
      className={`panel rounded-lg transition-colors ${
        dragging
          ? "bg-primary/5 outline-2 outline-offset-8 outline-dashed outline-primary"
          : ""
      }`}
      aria-labelledby={headingId}
      data-machine="import"
      data-state={state.status}
      aria-busy={state.status === "reading"}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        // Moving onto a child fires dragleave on the parent; ignore it
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setDragging(false);
        }
      }}
      onDrop={onDrop}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id={headingId} className="panel-title">
          Data
        </h2>
        <div className="flex gap-1">
          <SortRows />
          <button
            type="button"
            className="btn btn-xs"
            onClick={() => fileInputRef.current?.click()}
            title="Open a CSV or TSV file"
          >
            Import CSV
          </button>
          <button
            type="button"
            className={`btn btn-xs ${pasting ? "border-primary text-primary" : ""}`}
            aria-expanded={pasting}
            aria-controls={pasteId}
            onClick={() => setPasting(!pasting)}
            title="Paste cells from a spreadsheet"
          >
            Paste
          </button>
        </div>
      </div>
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED_FILES}
        onChange={onFileChange}
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
      />

      {pasting && (
        <div className="flex flex-col gap-2">
          <label htmlFor={pasteId} className="field-label">
            Or paste cells from Excel / Google Sheets
          </label>
          <textarea
            id={pasteId}
            rows={3}
            autoFocus
            value={pasteText}
            placeholder={"Label\tSeries 1\nA\t10"}
            className="textarea textarea-sm w-full font-mono"
            onChange={(e) => setPasteText(e.target.value)}
            onPaste={async (e) => {
              const text = e.clipboardData.getData("text/plain");
              if (!text.trim()) return;
              e.preventDefault();
              if (await importText(text)) setPasting(false);
            }}
          />
          {pasteText.trim() && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={async () => {
                if (await importText(pasteText)) {
                  setPasteText("");
                  setPasting(false);
                }
              }}
            >
              Import text
            </button>
          )}
        </div>
      )}

      {message && (
        <p
          role={state.status === "failed" ? "alert" : "status"}
          className={`text-xs ${state.status === "failed" ? "text-error" : "text-pencil"}`}
        >
          {message}
        </p>
      )}

      {children}

      {/* Dropping a file and pasting onto the page need a desktop */}
      <p className="hint [@media(hover:none)]:hidden">
        Drop a CSV here, or paste cells from a spreadsheet anywhere on the page.
      </p>
    </section>
  );
}
