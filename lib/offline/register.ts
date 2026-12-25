import { keepsHere } from "./plan";

/**
 * Starts the service worker (lib/offline/sw.ts), which keeps the site on the
 * device so it opens offline. Only a built site has one: `npm run dev`
 * doesn't, and a build served on this machine (`npm run preview`) starts it
 * only at "/?offline". Nothing waits on it and nothing is shown, so a browser
 * without service workers, or one that refuses, just stays online-only.
 */
export function keepSiteForOffline(): void {
  if (process.env.NODE_ENV !== "production") return;
  // A build with offline use switched off: its sw.js is the worker that
  // removes the one a browser already has (lib/offline/retire.ts)
  if (process.env.NEXT_PUBLIC_OFFLINE === "off") return;
  if (!keepsHere(window.location.hostname, window.location.search)) return;
  // Missing in some private windows, and on a page not served over https
  const workers = navigator.serviceWorker;
  if (!workers) return;
  const register = () => {
    workers
      .register("/sw.js")
      .catch((err) => console.warn("Offline use isn't available:", err));
  };
  // After the page has loaded, so keeping its files doesn't slow it down
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}
