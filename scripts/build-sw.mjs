// Writes out/sw.js, the service worker that keeps the built site on the
// device for offline use (lib/offline/sw.ts). Runs after `next build`, as it
// needs to know the build's files: their names go into the worker, with a
// hash of all their contents, so any change to the site makes a new worker
// and browsers fetch the new files.
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const OUT = "out";
const WORKER = "sw.js";

if (!existsSync(path.join(OUT, "index.html"))) {
  console.error("There's no built site in out/. Run `next build` first.");
  process.exit(1);
}

const files = readdirSync(OUT, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) =>
    path
      // parentPath from Node 20.12; path before it
      .relative(OUT, path.join(entry.parentPath ?? entry.path, entry.name))
      .split(path.sep)
      .join("/")
  )
  // An earlier run's worker
  .filter((file) => file !== WORKER)
  .sort();

const hash = createHash("sha256");
for (const file of files) {
  hash.update(file);
  hash.update("\0");
  hash.update(readFileSync(path.join(OUT, file)));
}
const version = hash.digest("hex").slice(0, 16);

await build({
  entryPoints: ["lib/offline/sw.ts"],
  bundle: true,
  format: "iife",
  target: "es2020",
  minify: true,
  legalComments: "none",
  outfile: path.join(OUT, WORKER),
  define: {
    __FILES__: JSON.stringify(files),
    __VERSION__: JSON.stringify(version),
  },
});

console.log(`Wrote ${OUT}/${WORKER} for build ${version} (${files.length} files)`);
