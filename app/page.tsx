"use client";

import { useEffect, useState } from "react";
import { hydrateLibrary } from "@/lib/library";
import { keepSiteForOffline } from "@/lib/offline/register";
import { hydrateChartStore } from "@/lib/store";
import ChartEditor from "@/components/ChartEditor";

export default function Home() {
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    hydrateChartStore()
      // The list of charts files the open one, so it loads second
      .then(hydrateLibrary)
      // A save that can't be read leaves the sample chart; never stay on the
      // spinner
      .catch((err) => console.error("Couldn't load the saved chart:", err))
      .finally(() => setHydrated(true));
  }, []);

  useEffect(keepSiteForOffline, []);

  if (!hydrated) {
    return (
      <div
        className="min-h-screen bg-base-200 flex items-center justify-center"
        data-machine="app"
        data-state="loading"
      >
        <span role="status" aria-label="Loading" className="flex gap-2">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="size-3 animate-bounce rounded-full bg-base-content/40"
              style={{ animationDelay: `${i * 0.15}s` }}
            />
          ))}
        </span>
      </div>
    );
  }

  return <ChartEditor />;
}
