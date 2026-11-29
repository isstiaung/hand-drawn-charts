// Everything a change should pass before it's released, in one command:
//
//   npm run check
//
// Lint, types, tests (including "the renderer bundle is current"), the
// static build, and whether Cloudflare's npm 10 accepts the lockfile. Each
// step's output is shown only when it fails. Exits non-zero if any step did.
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const steps = [
  { name: "lint", cmd: "npx", args: ["eslint", "."] },
  { name: "types", cmd: "npx", args: ["tsc", "--noEmit"] },
  { name: "tests", cmd: "npx", args: ["vitest", "run"] },
  { name: "build", cmd: "npx", args: ["next", "build"], before: noDevServer },
  { name: "lockfile (npm 10)", run: lockfileCheck },
];

// `next build` rewrites .next/, which a running `next dev` is serving from
function noDevServer() {
  const ps = spawnSync("pgrep", ["-fl", "next dev"], { encoding: "utf8" });
  if (ps.stdout.trim()) {
    return "a `next dev` is running; building now would break it. Stop it and run again.";
  }
  return null;
}

// Workers Builds installs with `npm ci` on npm 10, which rejects lockfiles
// that newer npm accepts. A dry run in an empty folder checks just that.
function lockfileCheck() {
  const dir = mkdtempSync(path.join(tmpdir(), "lockfile-check-"));
  try {
    copyFileSync("package.json", path.join(dir, "package.json"));
    copyFileSync("package-lock.json", path.join(dir, "package-lock.json"));
    return spawnSync(
      "npx",
      ["-y", "npm@10", "ci", "--dry-run", "--ignore-scripts"],
      { cwd: dir, encoding: "utf8" }
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

let failed = 0;
const started = Date.now();
for (const step of steps) {
  const t0 = Date.now();
  const blocked = step.before?.();
  const result = blocked
    ? { status: 1, stdout: "", stderr: blocked }
    : (step.run?.() ??
      spawnSync(step.cmd, step.args, {
        encoding: "utf8",
        env: { ...process.env, FORCE_COLOR: "0" },
      }));
  const seconds = ((Date.now() - t0) / 1000).toFixed(1);
  if (result.status === 0) {
    console.log(`✓ ${step.name} (${seconds}s)`);
  } else {
    failed++;
    console.log(`✗ ${step.name} (${seconds}s)`);
    const output = `${result.stdout ?? ""}${result.stderr ?? ""}`
      .split("\n")
      .filter((line) => line.trim() && !line.startsWith("npm notice"))
      .slice(-25)
      .join("\n");
    console.log(output.replace(/^/gm, "    "));
  }
}

const total = ((Date.now() - started) / 1000).toFixed(0);
console.log(
  failed
    ? `\n${failed} of ${steps.length} checks failed (${total}s)`
    : `\nAll ${steps.length} checks passed (${total}s)`
);
process.exit(failed ? 1 : 0);
