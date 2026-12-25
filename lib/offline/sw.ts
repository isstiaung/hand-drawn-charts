// The service worker: keeps the built site on the device so the editor opens
// without a network. scripts/build-sw.mjs bundles this into out/sw.js after
// `next build`, filling in the build's files and a hash of them. The rules
// are in ./plan.ts.
//
// A new release's worker takes over as soon as it has all its files
// (skipWaiting), and removes the build before it. Waiting for every tab to
// close instead would leave the old build as the kept copy for days, and an
// old build opened after a newer one saves charts again without whatever it
// doesn't know of. A page already open has loaded all it needs: nothing in
// the editor is fetched late by a hashed name.
import {
  cacheName,
  freshOrKept,
  isOurCache,
  precachePaths,
  routeFor,
} from "./plan";

declare const __FILES__: string[];
declare const __VERSION__: string;

// The few parts of a service worker's scope used here. TypeScript's own
// types for it ("webworker") can't be loaded beside the page's ("dom").
interface Lasting {
  waitUntil(work: Promise<unknown>): void;
}
interface Asked extends Lasting {
  request: Request;
  respondWith(answer: Promise<Response>): void;
}
interface WorkerScope {
  addEventListener(
    type: "install" | "activate",
    listener: (event: Lasting) => void
  ): void;
  addEventListener(type: "fetch", listener: (event: Asked) => void): void;
  clients: { claim(): Promise<void> };
  skipWaiting(): Promise<void>;
  location: { origin: string };
}
const worker = self as unknown as WorkerScope;

const CACHE = cacheName(__VERSION__);
const PATHS = precachePaths(__FILES__);
const KEPT = new Set(PATHS);
// How long the network gets before the kept copy is shown instead
const PATIENCE_MS = 4000;

/**
 * Fetches the whole build into its cache. All or nothing: with one file
 * missing nothing is kept, which is what happens if the server has moved on
 * to another build, as no two builds have all the same file names.
 * "no-cache" checks each file with the server instead of trusting the
 * browser's own copy.
 */
async function keepBuild(): Promise<void> {
  const cache = await caches.open(CACHE);
  try {
    await cache.addAll(
      PATHS.map((path) => new Request(path, { cache: "no-cache" }))
    );
  } catch (err) {
    // Don't leave an empty cache behind for a build that was never kept
    if ((await cache.keys()).length === 0) await caches.delete(CACHE);
    throw err;
  }
}

worker.addEventListener("install", (event) => {
  // A failed install leaves the worker before this one in charge
  event.waitUntil(keepBuild().then(() => worker.skipWaiting()));
});

worker.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (isOurCache(name) && name !== CACHE) await caches.delete(name);
      }
      // Open pages are served by this worker from now on, without a reload
      await worker.clients.claim();
    })()
  );
});

worker.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== worker.location.origin) return;
  const route = routeFor(url.pathname, request.mode === "navigate", KEPT);
  if (route === "network") return;
  event.respondWith(
    (async () => {
      // By path alone: a link's "?..." doesn't change which file it is, nor
      // do the headers a server says its answer varies by. (Asked of
      // `caches`, as opening a cache that's gone would make an empty one.)
      const kept = await caches.match(url.pathname, {
        cacheName: CACHE,
        ignoreVary: true,
      });
      if (!kept) {
        // The cache is gone while the worker lives on (cleared by hand, or
        // by the browser to make room): opening the page fetches it again
        if (request.mode === "navigate") {
          event.waitUntil(keepBuild().catch(() => {}));
        }
        return fetch(request);
      }
      if (route === "kept-first") return kept;
      return freshOrKept(fetch(request), kept, PATIENCE_MS);
    })()
  );
});
