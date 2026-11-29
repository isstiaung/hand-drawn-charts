"use client";

import { useEffect, useState } from "react";
import { hydrateChartStore } from "@/lib/store";
import ChartEditor from "@/components/ChartEditor";

export default function Home() {
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    hydrateChartStore()
      // A save that can't be read leaves the sample chart; never stay on the
      // spinner
      .catch((err) => console.error("Couldn't load the saved chart:", err))
      .finally(() => setHydrated(true));
  }, []);

  if (!hydrated) {
    return (
      <div
        className="min-h-screen bg-base-200 flex items-center justify-center"
        data-machine="app"
        data-state="loading"
      >
        <span className="loading loading-dots loading-lg" />
      </div>
    );
  }

  return <ChartEditor />;
}
