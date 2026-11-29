"use client";

import type { CopyState } from "@/lib/machines/copyFlow";
import { buildShareUrl } from "@/lib/share";
import { pickSnapshot } from "@/lib/snapshot";
import { useChartStore } from "@/lib/store";
import { useCopyFlow } from "./hooks";

/** Some chat apps and email clients cut off longer URLs */
const LONG_URL_LENGTH = 8000;

type Link = { long: boolean };

// Module-level so it's stable: useCopyFlow runs it when the state changes
async function prepareLink() {
  const text = await buildShareUrl(
    pickSnapshot(useChartStore.getState()),
    window.location
  );
  return { text, result: { long: text.length > LONG_URL_LENGTH } };
}

function message(state: CopyState<Link>): string | null {
  switch (state.status) {
    case "copied":
      return state.result.long
        ? "Link copied. It's long, so some apps may cut it off."
        : "Link copied. Anyone with it sees this chart.";
    case "failed":
      return state.message;
    default:
      return null;
  }
}

export default function ShareButton() {
  const { state, start } = useCopyFlow<Link>({
    prepare: prepareLink,
    promptLabel: "Copy this link:",
    failMessage: "Couldn't create a link.",
    resetAfterMs: 4000,
  });
  const text = message(state);

  return (
    <div
      className="flex flex-col gap-1"
      data-machine="share"
      data-state={state.status}
    >
      <button
        type="button"
        onClick={start}
        aria-busy={state.status === "preparing"}
        className="btn btn-sm btn-outline w-full"
        title="Copy a link that opens this chart. The data lives in the link itself."
      >
        🔗 {state.status === "preparing" ? "Making Link…" : "Copy Share Link"}
      </button>
      {text && (
        <p
          role={state.status === "failed" ? "alert" : "status"}
          className={`text-xs ${state.status === "failed" ? "text-error" : "text-base-content/70"}`}
        >
          {text}
        </p>
      )}
    </div>
  );
}
