/**
 * Starts the service worker (lib/offline/sw.ts), which keeps the site on the
 * device so it opens offline. Only a built site has one: `npm run dev`
 * doesn't. Nothing waits on it and nothing is shown, so a browser without
 * service workers, or one that refuses, just stays online-only.
 */
export function keepSiteForOffline(): void {
  if (process.env.NODE_ENV !== "production") return;
  if (!("serviceWorker" in navigator)) return;
  const register = () => {
    navigator.serviceWorker
      .register("/sw.js")
      .catch((err) => console.warn("Offline use isn't available:", err));
  };
  // After the page has loaded, so keeping its files doesn't slow it down
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}
