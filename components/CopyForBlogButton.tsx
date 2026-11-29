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
      className="relative"
      data-machine="blog-figure"
      data-state={state.status}
    >
      <button
        type="button"
        onClick={start}
        aria-busy={state.status === "preparing"}
        className="btn btn-sm"
        title="Copy the chart as a JSON figure definition that a blog draws in its own colours and fonts"
      >
        <span className="sm:hidden">Blog</span>
        <span className="hidden sm:inline">Copy for blog</span>
      </button>
      {figure && (
        <div role="status" className="popover-panel right-0 w-72 text-xs">
          <p>
            {/* After the manual fallback, nothing is known to be copied */}
            {state.status === "copied" ? "Copied. Save it" : "Save it"} as{" "}
            <code className="break-all">
              src/data/figures/{figure.name}.json
            </code>
            , then put this in the post:
          </p>
          <pre className="mt-2 overflow-x-auto rounded-md bg-base-200 p-2 select-all">
            {blogFigureFence(figure.name)}
          </pre>
          <button type="button" className="btn btn-xs mt-2" onClick={reset}>
            Done
          </button>
        </div>
      )}
      {state.status === "failed" && (
        <p
          role="alert"
          className="popover-panel right-0 w-60 p-3 text-xs text-error"
        >
          {state.message}
        </p>
      )}
    </div>
  );
}
