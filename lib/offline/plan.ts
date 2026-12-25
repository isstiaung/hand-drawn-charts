// What the service worker (lib/offline/sw.ts) keeps on the device and how it
// answers each request, as plain functions so they can be tested without one.
//
// One build of the site is kept whole, in a cache named after that build, and
// is never added to or changed afterwards: what's read from it always belongs
// together.

const PREFIX = "hdc-offline-";

/** The cache that holds one build of the site */
export function cacheName(version: string): string {
  return PREFIX + version;
}

/** Whether a cache is one of these, of any build */
export function isOurCache(name: string): boolean {
  return name.startsWith(PREFIX);
}

/**
 * Whether a page at this address starts the worker. On a developer's own
 * machine only when asked with "?offline": a worker outlives the server that
 * gave it, and would answer for whatever is served on that port next.
 */
export function keepsHere(hostname: string, search: string): boolean {
  const local =
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]" ||
    hostname.endsWith(".localhost");
  return !local || new URLSearchParams(search).has("offline");
}

/** Next's built files: each name carries a hash of its contents */
const HASHED = "/_next/static/";

// Built files the open editor never asks for: pages for crawlers and link
// previews, the worker itself, and the page Next writes for client-side
// navigation, which a one-page site doesn't do
const NOT_KEPT = new Set([
  "404.html",
  "index.txt",
  "og.png",
  "robots.txt",
  "sitemap.xml",
  "sw.js",
]);

/**
 * The addresses to keep, from the files of a build (paths inside out/). The
 * page is kept as "/", the address it's served at: "/index.html" answers with
 * a redirect, which a browser won't accept in place of a page.
 */
export function precachePaths(files: readonly string[]): string[] {
  const paths: string[] = [];
  for (const file of files) {
    if (NOT_KEPT.has(file)) continue;
    // Beside the fonts sit their licences
    if (file.startsWith("fonts/") && !file.endsWith(".woff2")) continue;
    paths.push(file === "index.html" ? "/" : "/" + file);
  }
  return paths.sort();
}

/**
 * How a GET to this site is answered:
 *
 * - `kept-first`: a file whose name is a hash of its contents can't have
 *   changed, so the kept copy is used without asking the network.
 * - `network-first`: the page and the files with plain names (fonts, icons)
 *   come from the network, so a new release shows at once, and from the kept
 *   copy when the network fails or is too slow.
 * - `network`: anything not kept is left to the browser, a newer release's
 *   hashed files among them.
 */
export type Route = "kept-first" | "network-first" | "network";

export function routeFor(
  pathname: string,
  isNavigation: boolean,
  kept: ReadonlySet<string>
): Route {
  // A page other than the editor is a 404, which is the network's to say
  if (isNavigation) return pathname === "/" ? "network-first" : "network";
  if (!kept.has(pathname)) return "network";
  return pathname.startsWith(HASHED) ? "kept-first" : "network-first";
}

/**
 * The network's answer if it comes in time and is a good one, otherwise the
 * kept copy. A redirect is passed on, as it's the browser's to follow.
 */
export async function freshOrKept(
  fresh: Promise<Response>,
  kept: Response,
  patienceMs: number
): Promise<Response> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooSlow = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), patienceMs);
  });
  try {
    const answer = await Promise.race([fresh, tooSlow]);
    if (answer && (answer.ok || answer.type === "opaqueredirect")) {
      return answer;
    }
    return kept;
  } catch {
    return kept;
  } finally {
    clearTimeout(timer);
  }
}
