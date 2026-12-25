// The service worker: keeps the built site on the device so the editor opens
// without a network. scripts/build-sw.mjs bundles this into out/sw.js after
// `next build`, filling in the build's files and a hash of them. The rules
// are in ./plan.ts.
//
// A new release is fetched in the background and takes over only once every
// tab of the old one has closed (no skipWaiting): a page already open keeps
// the files it was built with, so it never loads half of each. Online, the
// page itself comes from the network first, so nobody waits for that to see
// a release.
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
  location: { origin: string };
}
const worker = self as unknown as WorkerScope;

const CACHE = cacheName(__VERSION__);
const PATHS = precachePaths(__FILES__);
const KEPT = new Set(PATHS);
// How long the network gets before the kept copy is shown instead
const PATIENCE_MS = 4000;

worker.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // All or nothing: one file missing fails the install, and the worker
      // before this one stays. "no-cache" checks each file with the server
      // instead of trusting the browser's own copy.
      await cache.addAll(
        PATHS.map((path) => new Request(path, { cache: "no-cache" }))
      );
    })()
  );
});

worker.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (isOurCache(name) && name !== CACHE) await caches.delete(name);
      }
      // Only matters the first time: the page that installed this is served
      // by it from now on, without a reload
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
      const cache = await caches.open(CACHE);
      // By path alone: a link's "?..." doesn't change which file it is, nor
      // do the headers a server says its answer varies by
      const kept = await cache.match(url.pathname, { ignoreVary: true });
      // The browser may have cleared the cache to make room
      if (!kept) return fetch(request);
      if (route === "kept-first") return kept;
      return freshOrKept(fetch(request), kept, PATIENCE_MS);
    })()
  );
});
