"use client";

import { useState } from "react";
import {
  blogFigureFence,
  blogFigureJson,
  blogFigureName,
} from "@/lib/blogFigure";
import { pickSnapshot } from "@/lib/snapshot";
import { useChartStore } from "@/lib/store";

export default function CopyForBlogButton() {
  // The figure's name once copied: the next step needs it, so it stays up
  const [copied, setCopied] = useState<string | null>(null);

  const copy = async () => {
    const chart = pickSnapshot(useChartStore.getState());
    const json = blogFigureJson(chart);
    try {
      await navigator.clipboard.writeText(json);
    } catch {
      // Clipboard access denied (e.g. insecure context); let the user copy it
      window.prompt("Copy this figure definition:", json);
    }
    setCopied(blogFigureName(chart));
  };

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={copy}
        className="btn btn-sm btn-outline w-full"
        title="Copy the chart as a JSON figure definition that a blog draws in its own colours and fonts"
      >
        📝 Copy for Blog
      </button>
      {copied && (
        <div role="status" className="text-xs text-base-content/70">
          <p>
            Copied. Save it as{" "}
            <code className="break-all">src/data/figures/{copied}.json</code>,
            then put this in the post:
          </p>
          <pre className="bg-base-200 rounded p-2 mt-1 select-all">
            {blogFigureFence(copied)}
          </pre>
          <button
            type="button"
            className="link mt-1"
            onClick={() => setCopied(null)}
          >
            Done
          </button>
        </div>
      )}
    </div>
  );
}
