"use client";

import {
  blogFigureFence,
  blogFigureJson,
  blogFigureName,
} from "@/lib/blogFigure";
import { pickSnapshot } from "@/lib/snapshot";
import { useChartStore } from "@/lib/store";
import { useCopyFlow } from "./hooks";

type Figure = { name: string };

// Module-level so it's stable: useCopyFlow runs it when the state changes
async function prepareFigure() {
  const chart = pickSnapshot(useChartStore.getState());
  return {
    text: blogFigureJson(chart),
    result: { name: blogFigureName(chart) },
  };
}

export default function CopyForBlogButton() {
  // No timeout: the next steps need the figure's name, so they stay up
  const { state, start, reset } = useCopyFlow<Figure>({
    prepare: prepareFigure,
    promptLabel: "Copy this figure definition:",
    failMessage: "Couldn't create the figure.",
  });
  const figure =
    state.status === "copied" || state.status === "manual"
      ? state.result
      : null;

  return (
    <div
      className="flex flex-col gap-1"
      data-machine="blog-figure"
      data-state={state.status}
    >
      <button
        type="button"
        onClick={start}
        aria-busy={state.status === "preparing"}
        className="btn btn-sm btn-outline w-full"
        title="Copy the chart as a JSON figure definition that a blog draws in its own colours and fonts"
      >
        📝 Copy for Blog
      </button>
      {figure && (
        <div role="status" className="text-xs text-base-content/70">
          <p>
            {/* After the manual fallback, nothing is known to be copied */}
            {state.status === "copied" ? "Copied. Save it" : "Save it"} as{" "}
            <code className="break-all">
              src/data/figures/{figure.name}.json
            </code>
            , then put this in the post:
          </p>
          <pre className="bg-base-200 rounded p-2 mt-1 select-all">
            {blogFigureFence(figure.name)}
          </pre>
          <button
            type="button"
            className="mt-1 cursor-pointer underline"
            onClick={reset}
          >
            Done
          </button>
        </div>
      )}
      {state.status === "failed" && (
        <p role="alert" className="text-xs text-error">
          {state.message}
        </p>
      )}
    </div>
  );
}
