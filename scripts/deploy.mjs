// Builds the committed code in a clean checkout and deploys it with Wrangler.
//
//   npm run deploy                  build main and deploy it
//   npm run deploy -- --build-only  build HEAD, any branch; deploy nothing
//
// Only main as it is on GitHub is deployed, so what's live is always merged
// work. The clean checkout keeps local files out of the build, and leaves
// this folder's .next/ alone, which a `next dev` may be serving.
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
const buildOnly = args[0] === "--build-only";
if (args.length > (buildOnly ? 1 : 0)) {
  stop("usage: npm run deploy [-- --build-only]");
}

function stop(message) {
  console.error(message);
  process.exit(1);
}

/** Runs git here and returns what it prints */
function git(...gitArgs) {
  const result = spawnSync("git", gitArgs, { encoding: "utf8" });
  if (result.status !== 0) {
    stop(`git ${gitArgs[0]} failed:\n${result.stderr}`);
  }
  return result.stdout.trim();
}

// The site's own address goes into its link previews and its sitemap at
// build time. It's kept out of the repo, in .env (.env.example)
function siteUrl() {
  if (!process.env.NEXT_PUBLIC_SITE_URL && existsSync(".env")) {
    process.loadEnvFile(".env");
  }
  const value = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  if (!URL.canParse(value) || new URL(value).protocol !== "https:") {
    stop(
      "Set NEXT_PUBLIC_SITE_URL to the site's https address, in .env or the environment: link previews need it."
    );
  }
  return new URL(value).origin;
}

process.chdir(git("rev-parse", "--show-toplevel"));
const site = siteUrl();

if (git("status", "--porcelain")) {
  stop("There are uncommitted changes, and only committed code is deployed.");
}
if (!buildOnly) {
  if (git("branch", "--show-current") !== "main") {
    stop("Only main is deployed. Run: git switch main && git pull");
  }
  git("fetch", "--quiet", "origin", "main");
  if (git("rev-parse", "HEAD") !== git("rev-parse", "FETCH_HEAD")) {
    stop("This main isn't the one on GitHub. Pull it, or merge yours first.");
  }
}

const commit = git("rev-parse", "--short", "HEAD");
// Its real path: on macOS the temporary folder is behind a link
const work = realpathSync(mkdtempSync(path.join(tmpdir(), "hdc-deploy-")));

/** Runs a step in the clean checkout, showing its output */
function run(cmd, ...cmdArgs) {
  const result = spawnSync(cmd, cmdArgs, {
    cwd: work,
    stdio: "inherit",
    env: { ...process.env, NEXT_PUBLIC_SITE_URL: site },
  });
  if (result.status !== 0) {
    throw new Error(`${cmd} ${cmdArgs.join(" ")} failed`);
  }
}

let failure = null;
try {
  console.log(`Building ${commit} for ${site}`);
  git("worktree", "add", "--detach", "--quiet", work, "HEAD");
  run("npm", "ci", "--no-audit", "--no-fund");
  run("npm", "run", "build");
  const html = readFileSync(path.join(work, "out", "index.html"), "utf8");
  if (!html.includes(`${site}/og.png`)) {
    throw new Error(`The built page's link preview doesn't point at ${site}`);
  }
  const sitemap = readFileSync(path.join(work, "out", "sitemap.xml"), "utf8");
  if (!sitemap.includes(`<loc>${site}/</loc>`)) {
    throw new Error(`The built sitemap doesn't point at ${site}`);
  }
  if (!existsSync(path.join(work, "out", "sw.js"))) {
    throw new Error("The build has no sw.js, so the site wouldn't open offline");
  }
  if (buildOnly) {
    run("npx", "wrangler", "deploy", "--dry-run");
    console.log(`Built ${commit}. Nothing was deployed.`);
  } else {
    // The tag says in Cloudflare which commit a version was built from
    run("npx", "wrangler", "deploy", "--tag", commit);
    console.log(`Deployed ${commit}. Now try ${site}`);
  }
} catch (err) {
  failure = err;
} finally {
  // This script made both the folder and its worktree entry
  rmSync(work, { recursive: true, force: true });
  spawnSync("git", ["worktree", "prune"]);
}
if (failure) stop(`Not deployed: ${failure.message}`);
