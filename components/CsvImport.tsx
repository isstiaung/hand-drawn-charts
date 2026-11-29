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

const ACCEPTED_FILES =
  ".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain";

export default function CsvImport() {
  const importCsvData = useChartStore((s) => s.importCsvData);
  const [dragging, setDragging] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [state, dispatch] = useReducer(importTransition, importIdle);
  const latest = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pasteId = useId();
  const message = importMessage(state);

  // The newest import wins (lib/machines/importFlow.ts): a slow file that
  // finishes after newer pasted cells is dropped, not applied over them
  const importFrom = useCallback(
    async (read: () => Promise<CsvParseResult>, source: string) => {
      const id = ++latest.current;
      dispatch({ type: "START", id, source });
      try {
        const { labels, seriesNames, data } = await read();
        if (id !== latest.current) return false;
        importCsvData(labels, seriesNames, data);
        dispatch({
          type: "LOADED",
          id,
          rows: labels.length,
          series: seriesNames.length,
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
    <div
      className="flex flex-col gap-2"
      data-machine="import"
      data-state={state.status}
      aria-busy={state.status === "reading"}
    >
      <h2 className="text-sm font-bold">Import Data</h2>
      <button
        type="button"
        className={`border-2 border-dashed rounded-lg p-4 text-center cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-primary ${
          dragging
            ? "border-primary bg-primary/10"
            : "border-base-300 hover:border-primary"
        }`}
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
        onClick={() => fileInputRef.current?.click()}
      >
        <span className="text-sm">Drop a CSV here or click to upload</span>
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED_FILES}
        onChange={onFileChange}
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
      />

      <label htmlFor={pasteId} className="text-xs text-base-content/70">
        Or paste cells from Excel / Google Sheets
      </label>
      <textarea
        id={pasteId}
        rows={2}
        value={pasteText}
        placeholder={"Label\tSeries 1\nA\t10"}
        className="textarea textarea-bordered textarea-sm w-full font-mono"
        onChange={(e) => setPasteText(e.target.value)}
        onPaste={(e) => {
          const text = e.clipboardData.getData("text/plain");
          if (!text.trim()) return;
          e.preventDefault();
          importText(text);
        }}
      />
      {pasteText.trim() && (
        <button
          type="button"
          className="btn btn-sm btn-outline"
          onClick={async () => {
            if (await importText(pasteText)) setPasteText("");
          }}
        >
          Import text
        </button>
      )}

      {message && (
        <p
          role={state.status === "failed" ? "alert" : "status"}
          className={`text-xs ${state.status === "failed" ? "text-error" : "text-base-content/70"}`}
        >
          {message}
        </p>
      )}
    </div>
  );
}
