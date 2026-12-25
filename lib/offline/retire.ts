// The off switch for offline use: the worker a build has when
// NEXT_PUBLIC_OFFLINE is "off" (scripts/build-sw.mjs). Browsers hold on to
// the last worker a site gave them, whatever is deployed afterwards, so
// offline use can only be withdrawn by a worker that replaces the one they
// have: this takes over at once, deletes the kept files and removes itself.
// It answers no requests, so everything comes from the network.
import { isOurCache } from "./plan";

interface Lasting {
  waitUntil(work: Promise<unknown>): void;
}
interface WorkerScope {
  addEventListener(
    type: "install" | "activate",
    listener: (event: Lasting) => void
  ): void;
  skipWaiting(): Promise<void>;
  registration: { unregister(): Promise<boolean> };
}
const worker = self as unknown as WorkerScope;

worker.addEventListener("install", (event) => {
  event.waitUntil(worker.skipWaiting());
});

worker.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (isOurCache(name)) await caches.delete(name);
      }
      await worker.registration.unregister();
    })()
  );
});
