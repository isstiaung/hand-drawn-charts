import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { renderChart } from "./render";

// lib-dist/render-chart.mjs is what the blog vendors: one file, committed.
const BUNDLE = path.resolve("lib-dist/render-chart.mjs");

const def = {
  chart: "stacked-bar",
  title: "Bundle check",
  series: ["a", "b"],
  rows: [
    { label: "x", values: [3, -1] },
    { label: "y", values: [4, 2] },
  ],
  seed: 3,
};
const opts = { palette: "classes", title: false, legend: false };

describe("the renderer bundle", () => {
  it("is rebuilt from the current source (npm run build:renderer)", () => {
    const fresh = execFileSync(
      process.execPath,
      [
        "-e",
        `import("esbuild").then(async ({ build }) => {
          const r = await build({ entryPoints: ["lib/chart/index.ts"], bundle: true, format: "esm", platform: "neutral", mainFields: ["module", "main"], target: "es2022", write: false, legalComments: "none" });
          process.stdout.write(r.outputFiles[0].text);
        })`,
      ],
      { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 }
    );
    const committed = readFileSync(BUNDLE, "utf8");
    expect(
      committed.endsWith(fresh),
      "lib-dist/render-chart.mjs is stale: run npm run build:renderer"
    ).toBe(true);
  });

  it("has no regex lookbehind: Safari before 16.4 can't load a file with one", () => {
    expect(readFileSync(BUNDLE, "utf8")).not.toMatch(/\(\?<[=!]/);
  });

  it("runs alone in plain Node and draws what the source draws", () => {
    // An empty folder: no node_modules to lean on
    const dir = mkdtempSync(path.join(tmpdir(), "render-chart-"));
    try {
      copyFileSync(BUNDLE, path.join(dir, "render-chart.mjs"));
      const body = execFileSync(
        process.execPath,
        [
          "--input-type=module",
          "-e",
          `import { renderChart } from "./render-chart.mjs";
           process.stdout.write(renderChart(${JSON.stringify(def)}, ${JSON.stringify(opts)}).body);`,
        ],
        { cwd: dir, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 }
      );
      expect(body).toBe(
        renderChart(def, opts as Parameters<typeof renderChart>[1]).body
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
